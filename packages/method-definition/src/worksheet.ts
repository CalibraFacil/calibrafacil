import {
  BOUNDARY_LIMITS,
  type DecimalText,
  type FormulaEvaluateStepsResult,
  type Outcome,
} from "@calibra-facil/math-engine/client";
import {
  engineFailureOf,
  EVALUATION_FORMULA_LIMITS,
  type EngineFailure,
  type MethodEngine,
} from "./engine";
import type { CalculationCause, EngineCallRecord } from "./types";

export type StepFailure = {
  readonly engine?: EngineFailure;
  readonly cause: CalculationCause;
};

export type StepOutcome =
  | { readonly ok: true; readonly value: DecimalText }
  | { readonly ok: false; readonly failure: StepFailure };

export type WorksheetStep = {
  readonly name: string;
  readonly formula: string;
  readonly values: ReadonlyMap<string, DecimalText>;
  readonly steps: readonly string[];
};

export function ownFailure(error: EngineFailure): StepFailure {
  return { engine: error, cause: { kind: "engine", error } };
}

export function consequenceOf(failure: StepFailure): StepFailure {
  return { cause: failure.cause };
}

export function missingFailure(name: string): StepFailure {
  return { cause: { kind: "missing", name } };
}

type Chunk = {
  readonly steps: WorksheetStep[];
  readonly valueNames: Set<string>;
};

function chunkSteps(steps: readonly WorksheetStep[]): Chunk[] {
  const chunks: Chunk[] = [];
  let current: Chunk = { steps: [], valueNames: new Set() };
  for (const step of steps) {
    const added = [...step.values.keys(), ...step.steps].filter(
      (name) => !current.valueNames.has(name),
    ).length;
    if (
      current.steps.length > 0 &&
      (current.steps.length >= BOUNDARY_LIMITS.steps ||
        current.valueNames.size + added > BOUNDARY_LIMITS.stepValues)
    ) {
      chunks.push(current);
      current = { steps: [], valueNames: new Set() };
    }
    current.steps.push(step);
    for (const name of step.values.keys()) current.valueNames.add(name);
    for (const name of step.steps) current.valueNames.add(name);
  }
  if (current.steps.length > 0) chunks.push(current);
  return chunks;
}

export function recordCall(
  calls: EngineCallRecord[],
  op: string,
  outcome: Outcome<{ inputFingerprint: string; resultFingerprint: string }>,
): void {
  calls.push(
    outcome.ok
      ? {
          op,
          inputFingerprint: outcome.result.inputFingerprint,
          resultFingerprint: outcome.result.resultFingerprint,
        }
      : {
          op,
          refused: {
            code: outcome.error.code,
            path: outcome.error.path,
            params: outcome.error.params,
          },
        },
  );
}

export function runWorksheet(
  engine: MethodEngine,
  steps: readonly WorksheetStep[],
  prior: ReadonlyMap<string, StepOutcome>,
  calls: EngineCallRecord[],
): Map<string, StepOutcome> {
  const outcomes = new Map<string, StepOutcome>();
  for (const chunk of chunkSteps(steps)) {
    const inChunk = new Set(chunk.steps.map((step) => step.name));
    const values = new Map<string, DecimalText>();
    const sent: WorksheetStep[] = [];
    for (const step of chunk.steps) {
      let blocked: StepFailure | undefined;
      for (const dependency of step.steps) {
        if (inChunk.has(dependency)) {
          const earlier = outcomes.get(dependency);
          if (earlier && !earlier.ok)
            blocked ??= consequenceOf(earlier.failure);
          continue;
        }
        const known = outcomes.get(dependency) ?? prior.get(dependency);
        if (known === undefined) continue;
        if (known.ok) values.set(dependency, known.value);
        else blocked ??= consequenceOf(known.failure);
      }
      if (blocked) {
        outcomes.set(step.name, { ok: false, failure: blocked });
        continue;
      }
      for (const [name, value] of step.values) values.set(name, value);
      sent.push(step);
    }
    if (sent.length === 0) continue;
    const [outcome] = engine.batch([
      {
        op: "formula.evaluateSteps",
        input: {
          values: Object.fromEntries(values),
          steps: sent.map((step) => ({
            name: step.name,
            formula: step.formula,
          })),
        },
        options: { formulaLimits: EVALUATION_FORMULA_LIMITS },
      },
    ]);
    if (outcome === undefined)
      throw new Error("the engine answered no worksheet");
    recordCall(calls, "formula.evaluateSteps", outcome);
    readWorksheet(outcome, sent, outcomes);
  }
  return outcomes;
}

function readWorksheet(
  outcome: Outcome<FormulaEvaluateStepsResult>,
  sent: readonly WorksheetStep[],
  outcomes: Map<string, StepOutcome>,
): void {
  if (!outcome.ok) {
    const failure = ownFailure(engineFailureOf(outcome.error));
    for (const step of sent) outcomes.set(step.name, { ok: false, failure });
    return;
  }
  outcome.result.steps.forEach((result) => {
    if ("value" in result) {
      outcomes.set(result.name, { ok: true, value: result.value });
      return;
    }
    const error = result.error;
    if (error.code === "ERR_DEPENDENCY_FAILED") {
      const dependency = outcomes.get(error.params.step);
      outcomes.set(result.name, {
        ok: false,
        failure:
          dependency && !dependency.ok
            ? { engine: error, cause: dependency.failure.cause }
            : ownFailure(error),
      });
      return;
    }
    outcomes.set(result.name, { ok: false, failure: ownFailure(error) });
  });
}
