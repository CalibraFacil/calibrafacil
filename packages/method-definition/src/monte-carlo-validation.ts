import type {
  MathEngineError,
  ModelInput,
  ModelOptions,
  ModelResult,
  MonteCarloResult,
  MonteCarloVerdict,
} from "@calibra-facil/math-engine";
import {
  absoluteDecimal,
  addDecimals,
  canonicalDecimalText,
  compareDecimals,
  isZeroDecimal,
  leadingDigitExponent,
  multiplyDecimals,
  subtractDecimals,
  toExactDecimal,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";
import { isRecord } from "@calibra-facil/shared/record";

import {
  methodEngineIdentity,
  type MethodEngine,
  type MethodEngineIdentity,
} from "./engine";
import { evaluatePlan } from "./evaluation";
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

export type MonteCarloEndpointDirection =
  | "wider"
  | "shorter"
  | "equal"
  | "unresolved";

export type MonteCarloEndpointState = "within" | "undecided" | "beyond";

export type MonteCarloEndpoint = {
  readonly direction: MonteCarloEndpointDirection;
  readonly difference: string;
  readonly state: MonteCarloEndpointState | null;
};

export type MonteCarloNotComparableReason =
  | "noStandardDeviation"
  | "zeroSpread"
  | "directionUnresolved"
  | "unknown";

export type MonteCarloRunAssessment =
  | {
      readonly outcome:
        | "validated"
        | "conservative"
        | "optimistic"
        | "inconclusive";
      readonly low: MonteCarloEndpoint;
      readonly high: MonteCarloEndpoint;
    }
  | {
      readonly outcome: "notComparable";
      readonly reason: MonteCarloNotComparableReason;
      readonly quantities: readonly string[];
      readonly low: MonteCarloEndpoint | null;
      readonly high: MonteCarloEndpoint | null;
    };

export type MonteCarloRunOutcomeKind = MonteCarloRunAssessment["outcome"];

export type MonteCarloValidationVerdict =
  | "validated"
  | "conservative"
  | "optimistic"
  | "inconclusive"
  | "notComparable"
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

const TWO: ExactDecimal = { negative: false, coefficient: 2n, exponent: 0 };

function decimalOf(value: string | undefined): ExactDecimal | null {
  return value === undefined ? null : toExactDecimal(value);
}

function sideDirection(
  side: "low" | "high",
  gum: ExactDecimal,
  monteCarlo: ExactDecimal,
  difference: ExactDecimal | null,
): MonteCarloEndpointDirection {
  const outward = (order: number): MonteCarloEndpointDirection =>
    order === 0
      ? "equal"
      : (side === "low") === order < 0
        ? "wider"
        : "shorter";
  if (difference === null || isZeroDecimal(difference)) {
    return outward(compareDecimals(gum, monteCarlo));
  }
  const toBelow = absoluteDecimal(
    subtractDecimals(monteCarlo, subtractDecimals(gum, difference)),
  );
  const toAbove = absoluteDecimal(
    subtractDecimals(monteCarlo, addDecimals(gum, difference)),
  );
  const halfUnit = halfUnitOfReportedFigure(monteCarlo);
  if (
    compareDecimals(toBelow, halfUnit) <= 0 &&
    compareDecimals(toAbove, halfUnit) <= 0
  ) {
    return "unresolved";
  }
  const order = compareDecimals(toBelow, toAbove);
  if (order === 0) return "unresolved";
  return outward(order < 0 ? 1 : -1);
}

const REPORTED_SIGNIFICANT_DIGITS = 6;

function halfUnitOfReportedFigure(value: ExactDecimal): ExactDecimal {
  if (isZeroDecimal(value)) return value;
  return {
    negative: false,
    coefficient: 5n,
    exponent: leadingDigitExponent(value) - REPORTED_SIGNIFICANT_DIGITS,
  };
}

function endpointState(
  difference: ExactDecimal,
  standardError: ExactDecimal,
  delta: ExactDecimal,
): MonteCarloEndpointState {
  const margin = multiplyDecimals(TWO, standardError);
  if (compareDecimals(addDecimals(difference, margin), delta) <= 0) {
    return "within";
  }
  return compareDecimals(subtractDecimals(difference, margin), delta) > 0
    ? "beyond"
    : "undecided";
}

function measuredEndpoint(
  side: "low" | "high",
  gum: ExactDecimal | null,
  monteCarlo: ExactDecimal | null,
): MonteCarloEndpoint | null {
  if (gum === null || monteCarlo === null) return null;
  const difference = absoluteDecimal(subtractDecimals(gum, monteCarlo));
  return {
    direction: sideDirection(side, gum, monteCarlo, null),
    difference: canonicalDecimalText(difference),
    state: null,
  };
}

function quantitiesWithoutVariance(input: ModelInput): string[] {
  return Object.entries(input.quantities).flatMap(([symbol, quantity]) => {
    const source = quantity.uncertainty;
    const tDistributed =
      source.kind === "typeA" ||
      source.kind === "standard" ||
      source.kind === "normal";
    if (!tDistributed) return [];
    const stated =
      quantity.degreesOfFreedom === undefined
        ? null
        : toExactDecimal(quantity.degreesOfFreedom);
    const degrees =
      stated ??
      (source.kind === "typeA" && quantity.degreesOfFreedom === undefined
        ? toExactDecimal(String(source.observations.length - 1))
        : null);
    return degrees !== null && compareDecimals(degrees, TWO) <= 0
      ? [symbol]
      : [];
  });
}

function notComparable(
  reason: MonteCarloNotComparableReason,
  quantities: readonly string[],
  gum: { readonly low: string; readonly high: string },
  run: MonteCarloResult,
): MonteCarloRunAssessment {
  return {
    outcome: "notComparable",
    reason,
    quantities,
    low: measuredEndpoint(
      "low",
      toExactDecimal(gum.low),
      toExactDecimal(run.symmetricInterval.low),
    ),
    high: measuredEndpoint(
      "high",
      toExactDecimal(gum.high),
      toExactDecimal(run.symmetricInterval.high),
    ),
  };
}

function strip({
  direction,
  difference,
  state,
}: MonteCarloEndpoint): MonteCarloEndpoint {
  return { direction, difference, state };
}

export function assessMonteCarloRun(params: {
  readonly request: ModelInput;
  readonly gumInterval: { readonly low: string; readonly high: string };
  readonly monteCarlo: MonteCarloResult;
}): MonteCarloRunAssessment {
  const run = params.monteCarlo;
  const against = run.againstGum;
  if (against === undefined) {
    if (run.standardDeviation === undefined) {
      return notComparable(
        "noStandardDeviation",
        quantitiesWithoutVariance(params.request),
        params.gumInterval,
        run,
      );
    }
    const spread = toExactDecimal(run.standardDeviation);
    return notComparable(
      spread !== null && isZeroDecimal(spread) ? "zeroSpread" : "unknown",
      [],
      params.gumInterval,
      run,
    );
  }
  const delta = decimalOf(against.delta);
  const sides = (["low", "high"] as const).map((side) => {
    const difference = decimalOf(side === "low" ? against.dLow : against.dHigh);
    const standardError = decimalOf(
      side === "low" ? against.standardErrorLow : against.standardErrorHigh,
    );
    const gum = decimalOf(params.gumInterval[side]);
    const monteCarlo = decimalOf(run.symmetricInterval[side]);
    if (
      difference === null ||
      standardError === null ||
      delta === null ||
      gum === null ||
      monteCarlo === null
    ) {
      return null;
    }
    return {
      direction: sideDirection(side, gum, monteCarlo, difference),
      difference: canonicalDecimalText(difference),
      state: endpointState(difference, standardError, delta),
      excess: subtractDecimals(
        subtractDecimals(difference, multiplyDecimals(TWO, standardError)),
        delta,
      ),
    };
  });
  const [low, high] = sides;
  if (!low || !high) {
    return notComparable("unknown", [], params.gumInterval, run);
  }
  const endpoints = [low, high];
  for (const endpoint of endpoints) {
    if (against.verdict === "validated") endpoint.state = "within";
    if (against.verdict === "inconclusive" && endpoint.state === "beyond") {
      endpoint.state = "undecided";
    }
  }
  if (
    against.verdict === "notValidated" &&
    low.state !== "beyond" &&
    high.state !== "beyond"
  ) {
    const order = compareDecimals(low.excess, high.excess);
    if (order >= 0) low.state = "beyond";
    if (order <= 0) high.state = "beyond";
  }
  const beyond = endpoints.filter((endpoint) => endpoint.state === "beyond");
  const judged = (
    outcome: "validated" | "conservative" | "optimistic" | "inconclusive",
  ): MonteCarloRunAssessment => ({
    outcome,
    low: strip(low),
    high: strip(high),
  });
  if (against.verdict === "validated") return judged("validated");
  if (beyond.some((endpoint) => endpoint.direction === "shorter")) {
    return judged("optimistic");
  }
  if (beyond.some((endpoint) => endpoint.direction === "unresolved")) {
    return {
      outcome: "notComparable",
      reason: "directionUnresolved",
      quantities: [],
      low: strip(low),
      high: strip(high),
    };
  }
  if (against.verdict === "inconclusive") return judged("inconclusive");
  return endpoints.some(
    (endpoint) =>
      endpoint.state === "undecided" && endpoint.direction !== "wider",
  )
    ? judged("inconclusive")
    : judged("conservative");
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
  const gumInterval = interval(result.value, result.expandedUncertainty);
  return {
    kind: "run",
    inputFingerprint: result.inputFingerprint,
    resultFingerprint: result.resultFingerprint,
    value: result.value,
    expandedUncertainty: result.expandedUncertainty,
    coverageProbability: probability,
    gumInterval,
    monteCarlo: run,
    verdict: run.againstGum?.verdict ?? null,
    assessment: assessMonteCarloRun({
      request: slot.request.input,
      gumInterval,
      monteCarlo: run,
    }),
    diagnostics: result.diagnostics.map((diagnostic) => diagnostic.code),
  };
}

const NON_BLOCKING_ORDER = [
  "notComparable",
  "inconclusive",
  "conservative",
  "validated",
] as const;

export function monteCarloValidationVerdict(
  runs: readonly Pick<MonteCarloRunRecord, "outcome">[],
  failures: readonly MonteCarloSlotFailure[],
): MonteCarloValidationVerdict {
  const outcomes = new Set(
    runs.map(({ outcome }) =>
      outcome.kind === "run" ? outcome.assessment.outcome : null,
    ),
  );
  if (outcomes.has("optimistic")) return "optimistic";
  if (runs.length === 0 || failures.length > 0 || outcomes.has(null)) {
    return "incomplete";
  }
  return (
    NON_BLOCKING_ORDER.find((outcome) => outcomes.has(outcome)) ?? "incomplete"
  );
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
  readonly significantDigits?: number;
  readonly ranBy: string;
  readonly ranAt: string;
}): MonteCarloValidationRecord {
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
  return monteCarloValidationRecord({
    ...input,
    engine: methodEngineIdentity(input.engine),
    slots,
    failures,
    outcomes: slots.map((slot) => input.engine.batch([slot.request])[0]),
  });
}

export type MonteCarloApprovalProblem = "validation_required" | "optimistic";

const APPROVABLE_VERDICTS: ReadonlySet<unknown> =
  new Set<MonteCarloValidationVerdict>([
    "validated",
    "conservative",
    "inconclusive",
    "notComparable",
  ]);

export function monteCarloApprovalProblem(params: {
  readonly stored: unknown;
  readonly methodFingerprint: string;
  readonly previewResults: readonly MethodPreviewResult[];
  readonly previewScenarios: readonly MethodPreviewScenario[];
}): MonteCarloApprovalProblem | null {
  const record = isRecord(params.stored) ? params.stored : null;
  const current =
    record !== null &&
    record.methodFingerprint === params.methodFingerprint &&
    record.scenariosFingerprint ===
      previewScenariosFingerprint(params.previewScenarios);
  if (firstOrderDoubts(params.previewResults).length === 0) return null;
  if (!current) return "validation_required";
  if (record.verdict === "optimistic") return "optimistic";
  return APPROVABLE_VERDICTS.has(record.verdict) ? null : "validation_required";
}
