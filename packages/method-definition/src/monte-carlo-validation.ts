import type {
  MathEngineError,
  ModelInput,
  ModelOptions,
  ModelResult,
  MonteCarloResult,
  MonteCarloVerdict,
} from "@calibra-facil/math-engine";
import {
  addDecimals,
  canonicalDecimalText,
  subtractDecimals,
  toExactDecimal,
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

export type MonteCarloValidationVerdict =
  | "validated"
  | "notValidated"
  | "inconclusive"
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

export function firstOrderDoubts(
  previewResults: readonly MethodPreviewResult[],
): FirstOrderDoubt[] {
  const doubts: FirstOrderDoubt[] = [];
  for (const preview of previewResults) {
    for (const model of preview.measurementModelResults) {
      const scoped = Array.isArray(model.result);
      rowsOf(model.result).forEach((row, index) => {
        for (const code of FIRST_ORDER_DOUBT_CODES) {
          if (row.diagnostics.some((diagnostic) => diagnostic.code === code)) {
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
    diagnostics: result.diagnostics.map((diagnostic) => diagnostic.code),
  };
}

export function monteCarloValidationVerdict(
  runs: readonly Pick<MonteCarloRunRecord, "outcome">[],
  failures: readonly MonteCarloSlotFailure[],
): MonteCarloValidationVerdict {
  const verdicts = runs.map(({ outcome }) =>
    outcome.kind === "run" ? outcome.verdict : null,
  );
  if (verdicts.includes("notValidated")) return "notValidated";
  if (runs.length === 0 || failures.length > 0 || verdicts.includes(null)) {
    return "incomplete";
  }
  if (verdicts.includes("inconclusive")) return "inconclusive";
  return "validated";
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

export type MonteCarloApprovalProblem = "validation_required" | "not_validated";

export function monteCarloApprovalProblem(params: {
  readonly stored: unknown;
  readonly methodFingerprint: string;
  readonly previewResults: readonly MethodPreviewResult[];
  readonly previewScenarios: readonly MethodPreviewScenario[];
}): MonteCarloApprovalProblem | null {
  if (firstOrderDoubts(params.previewResults).length === 0) return null;
  const record = isRecord(params.stored) ? params.stored : null;
  const current =
    record !== null &&
    record.methodFingerprint === params.methodFingerprint &&
    record.scenariosFingerprint ===
      previewScenariosFingerprint(params.previewScenarios);
  if (!current) return "validation_required";
  if (record.verdict === "notValidated") return "not_validated";
  return record.verdict === "validated" || record.verdict === "inconclusive"
    ? null
    : "validation_required";
}
