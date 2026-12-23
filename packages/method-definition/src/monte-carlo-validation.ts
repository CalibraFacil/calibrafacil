import {
  BOUNDARY_LIMITS,
  type MathEngineError,
  type ModelInput,
  type ModelOptions,
  type ModelResult,
  type MonteCarloDeltaBasis,
  type MonteCarloResult,
  type MonteCarloSide,
  type MonteCarloVerdict,
} from "@calibra-facil/math-engine";
import {
  addDecimals,
  canonicalDecimalText,
  isZeroDecimal,
  subtractDecimals,
  toExactDecimal,
} from "@calibra-facil/shared/decimal";
import { isRecord } from "@calibra-facil/shared/record";

import {
  EVALUATION_FORMULA_LIMITS,
  methodEngineIdentity,
  type MethodEngine,
  type MethodEngineIdentity,
} from "./engine";
import { evaluatePlan } from "./evaluation";
import { COMPILED_EXECUTION_KEY } from "./execution-core";
import { fingerprintJson } from "./fingerprint";
import { collectEvaluationValues } from "./inputs";
import type {
  CompiledMethod,
  MeasurementModelPreviewResult,
  MethodDiagnostic,
  MethodPreviewResult,
  MethodPreviewScenario,
} from "./types";

export const MONTE_CARLO_SIGNIFICANT_DIGITS = 2;

export const MONTE_CARLO_WORK_LIMITS = {
  scenarios: 8,
  rowsPerTable: 64,
  slots: 32,
} as const;

const RUN_WORK = BOUNDARY_LIMITS.monteCarloWork;
const VALIDATION_WORK = 24_000_000_000;
const RUNS_PER_SLOT = 2;
const SLOWEST_WORK_PER_SECOND = 100_000_000;

export type MonteCarloWorkRefusal =
  | { readonly kind: "too_many_scenarios"; readonly count: number }
  | { readonly kind: "too_many_rows"; readonly count: number }
  | { readonly kind: "too_many_slots"; readonly count: number }
  | {
      readonly kind: "too_costly";
      readonly count: number;
      readonly model: string;
    };

export function monteCarloRunWork(slots: number): number {
  return Math.min(
    RUN_WORK,
    Math.floor(VALIDATION_WORK / (RUNS_PER_SLOT * Math.max(slots, 1))),
  );
}

export function monteCarloMaximumSeconds(slots: number): number {
  return Math.ceil(
    (slots * RUNS_PER_SLOT * monteCarloRunWork(slots)) /
      SLOWEST_WORK_PER_SECOND,
  );
}

export function monteCarloScenarioRefusal(
  scenarios: readonly Pick<MethodPreviewScenario, "inputs">[],
): MonteCarloWorkRefusal | null {
  if (scenarios.length > MONTE_CARLO_WORK_LIMITS.scenarios) {
    return { kind: "too_many_scenarios", count: scenarios.length };
  }
  const rows = Math.max(
    0,
    ...scenarios.flatMap((scenario) =>
      Object.values(scenario.inputs).map((value) =>
        Array.isArray(value) ? value.length : 0,
      ),
    ),
  );
  return rows > MONTE_CARLO_WORK_LIMITS.rowsPerTable
    ? { kind: "too_many_rows", count: rows }
    : null;
}

function withinWork(slot: MonteCarloSlot, maxWork: number): MonteCarloSlot {
  const monteCarlo = slot.request.options.monteCarlo;
  if (maxWork >= RUN_WORK || monteCarlo === undefined) return slot;
  return {
    ...slot,
    request: {
      ...slot.request,
      options: {
        ...slot.request.options,
        monteCarlo: { ...monteCarlo, maxWork },
      },
    },
  };
}

export type MonteCarloPrice =
  | { readonly ok: true; readonly slots: readonly MonteCarloSlot[] }
  | { readonly ok: false; readonly refusal: MonteCarloWorkRefusal };

export function priceMonteCarloSlots(
  slots: readonly MonteCarloSlot[],
  engine: MethodEngine,
): MonteCarloPrice {
  if (slots.length > MONTE_CARLO_WORK_LIMITS.slots) {
    return {
      ok: false,
      refusal: { kind: "too_many_slots", count: slots.length },
    };
  }
  const maxWork = monteCarloRunWork(slots.length);
  const bounded = slots.map((slot) => withinWork(slot, maxWork));
  const priced = engine.batch(
    bounded.flatMap(({ request }) => {
      const { monteCarlo, ...options } = request.options;
      return monteCarlo === undefined
        ? []
        : [
            {
              op: "model.estimate" as const,
              input: request.input,
              options: { ...options, monteCarlo },
            },
          ];
    }),
  );
  const tooCostly = bounded.filter((_, index) => {
    const outcome = priced[index];
    return (
      outcome !== undefined &&
      !outcome.ok &&
      outcome.error.code === "ERR_WORK_EXCEEDED"
    );
  });
  const [first] = tooCostly;
  return first === undefined
    ? { ok: true, slots: bounded }
    : {
        ok: false,
        refusal: {
          kind: "too_costly",
          count: tooCostly.length,
          model: first.modelLabel,
        },
      };
}

export const FIRST_ORDER_DOUBT_CODES = [
  "DIAG_SECOND_ORDER_SIGNIFICANT",
  "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
  "DIAG_ZERO_COMBINED_UNCERTAINTY",
] as const;

export type FirstOrderDoubtCode = (typeof FIRST_ORDER_DOUBT_CODES)[number];

export type FirstOrderDoubt = {
  readonly scenarioKey: string;
  readonly modelKey: string;
  readonly row: number | null;
  readonly code: FirstOrderDoubtCode;
};

export type MonteCarloRequest = {
  readonly op: "model.evaluate";
  readonly input: ModelInput;
  readonly options: ModelOptions;
};

export type MonteCarloSlot = {
  readonly scenarioKey: string;
  readonly scenarioLabel: string;
  readonly modelKey: string;
  readonly modelLabel: string;
  readonly unit: string | null;
  readonly row: number | null;
  readonly request: MonteCarloRequest;
};

export type MonteCarloSlotFailure = {
  readonly scenarioKey: string;
  readonly modelKey: string;
  readonly row: number | null;
  readonly reason: "evaluation_failed" | "no_coverage_probability";
};

export type MonteCarloEndpointDirection = "wider" | "shorter" | "equal";

export type MonteCarloEndpointState = "within" | "undecided" | "beyond";

export type MonteCarloEndpoint = {
  readonly direction: MonteCarloEndpointDirection;
  readonly difference: string;
  readonly state: MonteCarloEndpointState;
};

export type MonteCarloJudgedOutcome =
  | "validated"
  | "conservative"
  | "optimistic"
  | "inconclusive";

export type MonteCarloRunAssessment =
  | {
      readonly outcome: MonteCarloJudgedOutcome;
      readonly deltaBasis: MonteCarloDeltaBasis;
      readonly low: MonteCarloEndpoint;
      readonly high: MonteCarloEndpoint;
    }
  | {
      readonly outcome: "notComparable";
      readonly deltaBasis: null;
      readonly low: null;
      readonly high: null;
    };

export type TypeAInput = {
  readonly symbol: string;
  readonly readings: string;
  readonly degreesOfFreedom: string;
  readonly series: "observations" | "stated";
};

export type TypeADistributionCheck = {
  readonly quantities: readonly TypeAInput[];
  readonly request: MonteCarloRequest;
  readonly outcome:
    | {
        readonly kind: "run";
        readonly inputFingerprint: string;
        readonly resultFingerprint: string;
        readonly assessment: MonteCarloRunAssessment;
      }
    | { readonly kind: "unavailable" | "refused"; readonly reason: string };
  readonly explains: boolean;
};

export type MonteCarloRunOutcome =
  | {
      readonly kind: "run";
      readonly inputFingerprint: string;
      readonly resultFingerprint: string;
      readonly value: string;
      readonly expandedUncertainty: string;
      readonly coverageProbability: string;
      readonly gumInterval: { readonly low: string; readonly high: string };
      readonly monteCarlo: MonteCarloResult;
      readonly verdict: MonteCarloVerdict | null;
      readonly assessment: MonteCarloRunAssessment;
      readonly typeA: TypeADistributionCheck | null;
      readonly diagnostics: readonly string[];
    }
  | {
      readonly kind: "unavailable";
      readonly inputFingerprint: string;
      readonly resultFingerprint: string;
      readonly reason: string;
    }
  | {
      readonly kind: "refused";
      readonly code: string;
      readonly params: Readonly<Record<string, unknown>>;
    };

export type MonteCarloRunRecord = Omit<MonteCarloSlot, "request"> & {
  readonly request: MonteCarloRequest;
  readonly outcome: MonteCarloRunOutcome;
};

export type MonteCarloRunOutcomeKind =
  | MonteCarloJudgedOutcome
  | "optimisticTypeA"
  | "notComparable";

export type MonteCarloValidationVerdict =
  | MonteCarloRunOutcomeKind
  | "incomplete";

export type MonteCarloValidationRecord = {
  readonly methodFingerprint: string;
  readonly scenariosFingerprint: string;
  readonly engine: MethodEngineIdentity;
  readonly significantDigits: number;
  readonly ranAt: string;
  readonly ranBy: string;
  readonly runs: readonly MonteCarloRunRecord[];
  readonly failures: readonly MonteCarloSlotFailure[];
  readonly verdict: MonteCarloValidationVerdict;
};

export function previewScenariosFingerprint(
  scenarios: readonly MethodPreviewScenario[],
): string {
  return fingerprintJson(
    scenarios.map((scenario) => ({
      key: scenario.key,
      inputs: scenario.inputs,
      calibrationPhases: scenario.calibrationPhases ?? null,
    })),
    "monte-carlo-scenarios",
  );
}

function rowsOf(
  result: MeasurementModelPreviewResult["result"],
): ModelResult[] {
  return Array.isArray(result) ? result : [result];
}

function secondOrderSpread(row: ModelResult): boolean {
  const variance = toExactDecimal(row.secondOrder?.variance);
  return variance !== null && !variance.negative && !isZeroDecimal(variance);
}

function doubtedBy(row: ModelResult, code: FirstOrderDoubtCode): boolean {
  if (!row.diagnostics.some((diagnostic) => diagnostic.code === code)) {
    return false;
  }
  return code !== "DIAG_ZERO_COMBINED_UNCERTAINTY" || secondOrderSpread(row);
}

export function firstOrderDoubts(
  previewResults: readonly MethodPreviewResult[],
): FirstOrderDoubt[] {
  const doubts: FirstOrderDoubt[] = [];
  for (const preview of previewResults) {
    for (const model of preview.measurementModelResults) {
      const scoped = Array.isArray(model.result);
      rowsOf(model.result).forEach((row, index) => {
        for (const code of FIRST_ORDER_DOUBT_CODES) {
          if (doubtedBy(row, code)) {
            doubts.push({
              scenarioKey: preview.scenarioKey,
              modelKey: model.key,
              row: scoped ? index : null,
              code,
            });
          }
        }
      });
    }
  }
  return doubts;
}

function runProbability(
  method: CompiledMethod,
  modelKey: string,
  input: ModelInput,
  dominantProbability: string | undefined,
): string | null {
  if (input.coverageProbability !== undefined) return null;
  if (dominantProbability !== undefined) return dominantProbability;
  const model = method.measurementModels.find((item) => item.key === modelKey);
  return model?.coverage.kind === "factor" ? model.coverage.probability : null;
}

export function monteCarloSlots(
  method: CompiledMethod,
  scenarios: readonly MethodPreviewScenario[],
  engine: MethodEngine,
  significantDigits: number = MONTE_CARLO_SIGNIFICANT_DIGITS,
): { slots: MonteCarloSlot[]; failures: MonteCarloSlotFailure[] } {
  const slots: MonteCarloSlot[] = [];
  const failures: MonteCarloSlotFailure[] = [];
  for (const scenario of scenarios) {
    const diagnostics: MethodDiagnostic[] = [];
    const values = collectEvaluationValues(
      method.inputs,
      scenario.inputs,
      scenario.calibrationPhases,
      diagnostics,
    );
    const evaluation = evaluatePlan(
      engine,
      method,
      values,
      scenario.calibrationPhases,
    );
    for (const model of method.measurementModels) {
      const outcomes = evaluation.models.get(model.key);
      if (!outcomes) continue;
      const scoped = model.scope?.kind === "table_row";
      outcomes.forEach((outcome, index) => {
        const row = scoped ? index : null;
        const at = { scenarioKey: scenario.key, modelKey: model.key, row };
        if (!outcome.ok) {
          failures.push({ ...at, reason: "evaluation_failed" });
          return;
        }
        const fixedProbability = runProbability(
          method,
          model.key,
          outcome.request,
          outcome.dominant?.probability,
        );
        if (
          outcome.request.coverageProbability === undefined &&
          fixedProbability === null
        ) {
          failures.push({ ...at, reason: "no_coverage_probability" });
          return;
        }
        slots.push({
          ...at,
          scenarioLabel: scenario.label,
          modelLabel: model.label,
          unit: model.outputUnit ?? null,
          request: {
            op: "model.evaluate",
            input: outcome.request,
            options: {
              formulaLimits: EVALUATION_FORMULA_LIMITS,
              monteCarlo: {
                kind: "adaptive",
                significantDigits,
                ...(fixedProbability === null
                  ? {}
                  : { coverageProbability: fixedProbability }),
              },
            },
          },
        });
      });
    }
  }
  return { slots, failures };
}

function interval(
  value: string,
  expanded: string,
): { low: string; high: string } {
  const y = toExactDecimal(value);
  const u = toExactDecimal(expanded);
  if (y === null || u === null) return { low: value, high: value };
  return {
    low: canonicalDecimalText(subtractDecimals(y, u)),
    high: canonicalDecimalText(addDecimals(y, u)),
  };
}

function unavailableReason(result: ModelResult): string | null {
  for (const diagnostic of result.diagnostics) {
    if (diagnostic.code !== "DIAG_MONTE_CARLO_UNAVAILABLE") continue;
    const params: unknown = diagnostic.params;
    return isRecord(params) && typeof params.reason === "string"
      ? params.reason
      : "unknown";
  }
  return null;
}

const DIRECTION_OF_SIDE: Readonly<
  Record<MonteCarloSide, MonteCarloEndpointDirection>
> = {
  inside: "shorter",
  outside: "wider",
  equal: "equal",
};

export function assessMonteCarloRun(
  monteCarlo: MonteCarloResult,
): MonteCarloRunAssessment {
  const against = monteCarlo.againstGum;
  if (against === undefined) {
    return {
      outcome: "notComparable",
      deltaBasis: null,
      low: null,
      high: null,
    };
  }
  const low: MonteCarloEndpoint = {
    direction: DIRECTION_OF_SIDE[against.sideLow],
    difference: against.dLow,
    state: against.stateLow,
  };
  const high: MonteCarloEndpoint = {
    direction: DIRECTION_OF_SIDE[against.sideHigh],
    difference: against.dHigh,
    state: against.stateHigh,
  };
  const judged = (
    outcome: MonteCarloJudgedOutcome,
  ): MonteCarloRunAssessment => ({
    outcome,
    deltaBasis: against.deltaBasis,
    low,
    high,
  });
  const endpoints = [low, high];
  if (against.verdict === "validated") return judged("validated");
  if (
    endpoints.some(
      (endpoint) =>
        endpoint.state === "beyond" && endpoint.direction === "shorter",
    )
  ) {
    return judged("optimistic");
  }
  if (against.verdict === "inconclusive") return judged("inconclusive");
  return endpoints.some(
    (endpoint) =>
      endpoint.state === "undecided" && endpoint.direction !== "wider",
  )
    ? judged("inconclusive")
    : judged("conservative");
}

function typeAInputs(input: ModelInput, result: ModelResult): TypeAInput[] {
  return result.budget.flatMap((entry) => {
    if (entry.kind !== "typeA" || entry.degreesOfFreedom === "Infinity") {
      return [];
    }
    const source = input.quantities[entry.symbol]?.uncertainty;
    if (source?.kind !== "typeA") return [];
    const observations =
      "observations" in source && source.observations !== undefined
        ? source.observations.length
        : null;
    return [
      {
        symbol: entry.symbol,
        readings: String(source.averagedReadings ?? observations ?? ""),
        degreesOfFreedom: entry.degreesOfFreedom,
        series: observations === null ? "stated" : "observations",
      },
    ];
  });
}

function asNormalRequest(
  slot: MonteCarloSlot,
  result: ModelResult,
  quantities: readonly TypeAInput[],
): MonteCarloRequest {
  const replaced = { ...slot.request.input.quantities };
  for (const { symbol } of quantities) {
    const quantity = replaced[symbol];
    const entry = result.budget.find((item) => item.symbol === symbol);
    if (quantity === undefined || entry === undefined) continue;
    const {
      estimate: _estimate,
      uncertainty: _uncertainty,
      degreesOfFreedom: _degreesOfFreedom,
      ...rest
    } = quantity;
    replaced[symbol] = {
      ...rest,
      estimate: entry.estimate,
      uncertainty: { kind: "standard", variance: entry.variance },
      degreesOfFreedom: "Infinity",
    };
  }
  return {
    ...slot.request,
    input: { ...slot.request.input, quantities: replaced },
  };
}

export type TypeADistributionProbe = {
  readonly slotIndex: number;
  readonly quantities: readonly TypeAInput[];
  readonly request: MonteCarloRequest;
};

export function typeADistributionProbes(
  slots: readonly MonteCarloSlot[],
  outcomes: readonly (MonteCarloEngineOutcome | undefined)[],
): TypeADistributionProbe[] {
  return slots.flatMap((slot, slotIndex) => {
    const outcome = outcomes[slotIndex];
    if (!outcome?.ok || outcome.result.monteCarlo === undefined) return [];
    if (
      assessMonteCarloRun(outcome.result.monteCarlo).outcome !== "optimistic"
    ) {
      return [];
    }
    const quantities = typeAInputs(slot.request.input, outcome.result);
    if (quantities.length === 0) return [];
    return [
      {
        slotIndex,
        quantities,
        request: asNormalRequest(slot, outcome.result, quantities),
      },
    ];
  });
}

function typeADistributionCheck(
  probe: TypeADistributionProbe,
  outcome: MonteCarloEngineOutcome | undefined,
): TypeADistributionCheck {
  const base = { quantities: probe.quantities, request: probe.request };
  if (outcome === undefined || !outcome.ok) {
    return {
      ...base,
      outcome: {
        kind: "refused",
        reason: outcome === undefined ? "ERR_INTERNAL" : outcome.error.code,
      },
      explains: false,
    };
  }
  const run = outcome.result.monteCarlo;
  if (run === undefined) {
    return {
      ...base,
      outcome: {
        kind: "unavailable",
        reason: unavailableReason(outcome.result) ?? "unknown",
      },
      explains: false,
    };
  }
  const assessment = assessMonteCarloRun(run);
  return {
    ...base,
    outcome: {
      kind: "run",
      inputFingerprint: outcome.result.inputFingerprint,
      resultFingerprint: outcome.result.resultFingerprint,
      assessment,
    },
    explains:
      assessment.outcome !== "optimistic" &&
      assessment.outcome !== "notComparable",
  };
}

export function monteCarloRunOutcomeKind(
  outcome: MonteCarloRunOutcome,
): MonteCarloRunOutcomeKind | null {
  if (outcome.kind !== "run") return null;
  if (outcome.assessment.outcome === "optimistic" && outcome.typeA?.explains) {
    return "optimisticTypeA";
  }
  return outcome.assessment.outcome;
}

export function monteCarloRunOutcome(
  slot: MonteCarloSlot,
  outcome:
    | { readonly ok: true; readonly result: ModelResult }
    | {
        readonly ok: false;
        readonly error: {
          readonly code: string;
          readonly params: Readonly<Record<string, unknown>>;
        };
      },
  typeA: TypeADistributionCheck | null = null,
): MonteCarloRunOutcome {
  if (!outcome.ok) {
    return {
      kind: "refused",
      code: outcome.error.code,
      params: outcome.error.params,
    };
  }
  const result = outcome.result;
  const run = result.monteCarlo;
  if (run === undefined) {
    return {
      kind: "unavailable",
      inputFingerprint: result.inputFingerprint,
      resultFingerprint: result.resultFingerprint,
      reason: unavailableReason(result) ?? "unknown",
    };
  }
  const probability =
    result.coverageProbability ??
    (slot.request.options.monteCarlo?.coverageProbability !== undefined
      ? String(slot.request.options.monteCarlo.coverageProbability)
      : "");
  return {
    kind: "run",
    inputFingerprint: result.inputFingerprint,
    resultFingerprint: result.resultFingerprint,
    value: result.value,
    expandedUncertainty: result.expandedUncertainty,
    coverageProbability: probability,
    gumInterval: interval(result.value, result.expandedUncertainty),
    monteCarlo: run,
    verdict: run.againstGum?.verdict ?? null,
    assessment: assessMonteCarloRun(run),
    typeA,
    diagnostics: result.diagnostics.map((diagnostic) => diagnostic.code),
  };
}

const VERDICT_ORDER = [
  "optimistic",
  "incomplete",
  "optimisticTypeA",
  "notComparable",
  "inconclusive",
  "conservative",
  "validated",
] as const satisfies readonly MonteCarloValidationVerdict[];

export function monteCarloValidationVerdict(
  runs: readonly Pick<MonteCarloRunRecord, "outcome">[],
  failures: readonly MonteCarloSlotFailure[],
): MonteCarloValidationVerdict {
  const kinds = runs.map(({ outcome }) => monteCarloRunOutcomeKind(outcome));
  const present = new Set<MonteCarloValidationVerdict>(
    kinds.map((kind) => kind ?? "incomplete"),
  );
  if (runs.length === 0 || failures.length > 0) present.add("incomplete");
  return VERDICT_ORDER.find((verdict) => present.has(verdict)) ?? "incomplete";
}

export type MonteCarloEngineOutcome =
  | { readonly ok: true; readonly result: ModelResult }
  | { readonly ok: false; readonly error: MathEngineError };

export function monteCarloValidationRecord(input: {
  readonly method: CompiledMethod;
  readonly scenarios: readonly MethodPreviewScenario[];
  readonly engine: MethodEngineIdentity;
  readonly slots: readonly MonteCarloSlot[];
  readonly failures: readonly MonteCarloSlotFailure[];
  readonly outcomes: readonly (MonteCarloEngineOutcome | undefined)[];
  readonly probes?: readonly TypeADistributionProbe[];
  readonly probeOutcomes?: readonly (MonteCarloEngineOutcome | undefined)[];
  readonly significantDigits?: number;
  readonly ranBy: string;
  readonly ranAt: string;
}): MonteCarloValidationRecord {
  const checks = new Map<number, TypeADistributionCheck>();
  (input.probes ?? []).forEach((probe, index) => {
    checks.set(
      probe.slotIndex,
      typeADistributionCheck(probe, input.probeOutcomes?.[index]),
    );
  });
  const runs = input.slots.map((slot, index): MonteCarloRunRecord => {
    const outcome = input.outcomes[index];
    return {
      ...slot,
      outcome:
        outcome === undefined
          ? { kind: "refused", code: "ERR_INTERNAL", params: {} }
          : monteCarloRunOutcome(
              slot,
              outcome.ok
                ? outcome
                : {
                    ok: false,
                    error: {
                      code: outcome.error.code,
                      params: outcome.error.params,
                    },
                  },
              checks.get(index) ?? null,
            ),
    };
  });
  return {
    methodFingerprint: input.method.methodFingerprint,
    scenariosFingerprint: previewScenariosFingerprint(input.scenarios),
    engine: input.engine,
    significantDigits:
      input.significantDigits ?? MONTE_CARLO_SIGNIFICANT_DIGITS,
    ranAt: input.ranAt,
    ranBy: input.ranBy,
    runs,
    failures: input.failures,
    verdict: monteCarloValidationVerdict(runs, input.failures),
  };
}

export function runMonteCarloValidation(input: {
  readonly method: CompiledMethod;
  readonly scenarios: readonly MethodPreviewScenario[];
  readonly engine: MethodEngine;
  readonly significantDigits?: number;
  readonly ranBy: string;
  readonly ranAt: string;
}): MonteCarloValidationRecord {
  const { slots, failures } = monteCarloSlots(
    input.method,
    input.scenarios,
    input.engine,
    input.significantDigits,
  );
  const outcomes = slots.map((slot) => input.engine.batch([slot.request])[0]);
  const probes = typeADistributionProbes(slots, outcomes);
  return monteCarloValidationRecord({
    ...input,
    engine: methodEngineIdentity(input.engine),
    slots,
    failures,
    outcomes,
    probes,
    probeOutcomes: probes.map(
      (probe) => input.engine.batch([probe.request])[0],
    ),
  });
}

export type MonteCarloRunStop = "cancelled" | "timed_out";

export type MonteCarloStepwiseOutcome =
  | { readonly kind: "completed"; readonly record: MonteCarloValidationRecord }
  | { readonly kind: "stopped"; readonly reason: MonteCarloRunStop }
  | { readonly kind: "refused"; readonly refusal: MonteCarloWorkRefusal };

export async function runMonteCarloValidationStepwise(input: {
  readonly method: CompiledMethod;
  readonly scenarios: readonly MethodPreviewScenario[];
  readonly engine: MethodEngine;
  readonly run: (
    request: MonteCarloRequest,
  ) => Promise<MonteCarloEngineOutcome | undefined>;
  readonly stop: () => Promise<MonteCarloRunStop | null>;
  readonly progress: (done: number, total: number) => Promise<void>;
  readonly ranBy: string;
  readonly ranAt: () => string;
}): Promise<MonteCarloStepwiseOutcome> {
  const { slots: asked, failures } = monteCarloSlots(
    input.method,
    input.scenarios,
    input.engine,
  );
  const price = priceMonteCarloSlots(asked, input.engine);
  if (!price.ok) return { kind: "refused", refusal: price.refusal };
  const { slots } = price;
  const outcomes: Array<MonteCarloEngineOutcome | undefined> = [];
  await input.progress(0, slots.length);
  for (const slot of slots) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const stop = await input.stop();
    if (stop !== null) return { kind: "stopped", reason: stop };
    // oxlint-disable-next-line eslint/no-await-in-loop
    outcomes.push(await input.run(slot.request));
    // oxlint-disable-next-line eslint/no-await-in-loop
    await input.progress(outcomes.length, slots.length);
  }
  const probes = typeADistributionProbes(slots, outcomes);
  const probeOutcomes: Array<MonteCarloEngineOutcome | undefined> = [];
  for (const probe of probes) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const stop = await input.stop();
    if (stop !== null) return { kind: "stopped", reason: stop };
    // oxlint-disable-next-line eslint/no-await-in-loop
    probeOutcomes.push(await input.run(probe.request));
  }
  return {
    kind: "completed",
    record: monteCarloValidationRecord({
      method: input.method,
      scenarios: input.scenarios,
      engine: methodEngineIdentity(input.engine),
      slots,
      failures,
      outcomes,
      probes,
      probeOutcomes,
      ranBy: input.ranBy,
      ranAt: input.ranAt(),
    }),
  };
}

export type MonteCarloApprovalProblem =
  | "validation_required"
  | "optimistic"
  | "type_a_confirmation_required"
  | "optimistic_confirmation_required";

export type MonteCarloFinding = "optimistic" | "optimisticTypeA";

const APPROVABLE_VERDICTS: ReadonlySet<unknown> =
  new Set<MonteCarloValidationVerdict>([
    "validated",
    "conservative",
    "inconclusive",
    "notComparable",
  ]);

export type MonteCarloApprovalInput = {
  readonly stored: unknown;
  readonly methodFingerprint: string;
  readonly engine: Pick<MethodEngineIdentity, "engineVersion" | "moduleSha256">;
  readonly previewResults: readonly MethodPreviewResult[];
  readonly previewScenarios: readonly MethodPreviewScenario[];
  readonly findingConfirmed?: boolean;
};

export function monteCarloRecordIsCurrent(
  params: Pick<
    MonteCarloApprovalInput,
    "stored" | "methodFingerprint" | "engine" | "previewScenarios"
  >,
): boolean {
  const record = isRecord(params.stored) ? params.stored : null;
  const engine = isRecord(record?.engine) ? record.engine : null;
  return (
    record !== null &&
    record.methodFingerprint === params.methodFingerprint &&
    record.scenariosFingerprint ===
      previewScenariosFingerprint(params.previewScenarios) &&
    engine !== null &&
    engine.moduleSha256 === params.engine.moduleSha256 &&
    engine.engineVersion === params.engine.engineVersion
  );
}

export function monteCarloFindingToConfirm(
  params: Omit<MonteCarloApprovalInput, "findingConfirmed">,
): MonteCarloFinding | null {
  if (!monteCarloRecordIsCurrent(params)) return null;
  const record = isRecord(params.stored) ? params.stored : null;
  const verdict = record?.verdict;
  const doubted = firstOrderDoubts(params.previewResults).length > 0;
  if (verdict === "optimisticTypeA") return "optimisticTypeA";
  if (verdict === "optimistic" && !doubted) return "optimistic";
  return null;
}

export function monteCarloApprovalProblem(
  params: MonteCarloApprovalInput,
): MonteCarloApprovalProblem | null {
  const record = isRecord(params.stored) ? params.stored : null;
  const current = monteCarloRecordIsCurrent(params);
  const confirmed = params.findingConfirmed === true;
  if (firstOrderDoubts(params.previewResults).length === 0) {
    if (!current) return null;
    if (record?.verdict === "optimistic") {
      return confirmed ? null : "optimistic_confirmation_required";
    }
    if (record?.verdict === "optimisticTypeA") {
      return confirmed ? null : "type_a_confirmation_required";
    }
    return null;
  }
  if (!current) return "validation_required";
  if (record?.verdict === "optimistic") return "optimistic";
  if (record?.verdict === "optimisticTypeA") {
    return confirmed ? null : "type_a_confirmation_required";
  }
  return APPROVABLE_VERDICTS.has(record?.verdict)
    ? null
    : "validation_required";
}

function isDoubtCode(value: unknown): value is FirstOrderDoubtCode {
  return FIRST_ORDER_DOUBT_CODES.some((code) => code === value);
}

function recordedRowDoubts(row: unknown): FirstOrderDoubtCode[] {
  if (!isRecord(row) || !Array.isArray(row.diagnostics)) return [];
  const secondOrder = isRecord(row.secondOrder) ? row.secondOrder : null;
  const variance = toExactDecimal(secondOrder?.variance);
  const spread =
    variance !== null && !variance.negative && !isZeroDecimal(variance);
  return row.diagnostics.flatMap((diagnostic) => {
    const code = isRecord(diagnostic) ? diagnostic.code : null;
    if (!isDoubtCode(code)) return [];
    return code !== "DIAG_ZERO_COMBINED_UNCERTAINTY" || spread ? [code] : [];
  });
}

export function recordedFirstOrderDoubtCodes(
  results: unknown,
): FirstOrderDoubtCode[] {
  const envelope = isRecord(results)
    ? results[COMPILED_EXECUTION_KEY]
    : undefined;
  const models =
    isRecord(envelope) && Array.isArray(envelope.measurementModelResults)
      ? envelope.measurementModelResults
      : [];
  const codes = new Set<FirstOrderDoubtCode>();
  for (const model of models) {
    if (!isRecord(model)) continue;
    const rows = Array.isArray(model.result) ? model.result : [model.result];
    for (const row of rows) {
      for (const code of recordedRowDoubts(row)) codes.add(code);
    }
  }
  return FIRST_ORDER_DOUBT_CODES.filter((code) => codes.has(code));
}

export function examinedFirstOrderDoubtCodes(
  params: Pick<
    MonteCarloApprovalInput,
    "stored" | "methodFingerprint" | "engine" | "previewScenarios"
  > & { readonly previewResults: readonly MethodPreviewResult[] },
): FirstOrderDoubtCode[] {
  if (!monteCarloRecordIsCurrent(params)) return [];
  const codes = new Set(
    firstOrderDoubts(params.previewResults).map((doubt) => doubt.code),
  );
  return FIRST_ORDER_DOUBT_CODES.filter((code) => codes.has(code));
}

export function unexaminedFirstOrderDoubtCodes(
  results: unknown,
  publicationEvidence: unknown,
): FirstOrderDoubtCode[] {
  const examined =
    isRecord(publicationEvidence) &&
    Array.isArray(publicationEvidence.examinedFirstOrderDoubts)
      ? publicationEvidence.examinedFirstOrderDoubts
      : [];
  return recordedFirstOrderDoubtCodes(results).filter(
    (code) => !examined.includes(code),
  );
}
