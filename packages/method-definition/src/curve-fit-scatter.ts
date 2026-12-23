import type {
  DecimalText,
  FitResult,
  FormulaEvaluateStepsInput,
} from "@calibra-facil/math-engine";
import {
  canonicalDecimalText,
  subtractDecimals,
  toExactDecimal,
} from "@calibra-facil/shared/decimal";

import { decimalOf } from "./decimal";
import type { MethodEngine } from "./engine";
import type {
  CompiledCurveFit,
  CurveFitPoint,
  CurveFitPredictionResult,
  EngineCallRecord,
} from "./types";
import { recordCall } from "./worksheet";

const PARTIAL_TERMS = 32;

export function stepValues(
  engine: MethodEngine,
  input: FormulaEvaluateStepsInput,
  calls: EngineCallRecord[],
): Map<string, DecimalText> | null {
  if (input.steps.length === 0) return new Map();
  const [outcome] = engine.batch([{ op: "formula.evaluateSteps", input }]);
  if (outcome === undefined) return null;
  recordCall(calls, "formula.evaluateSteps", outcome);
  if (!outcome.ok) return null;
  const values = new Map<string, DecimalText>();
  for (const step of outcome.result.steps) {
    if (!("value" in step)) return null;
    values.set(step.name, step.value);
  }
  return values;
}

type Steps = { name: string; formula: string }[];

function summed(steps: Steps, name: string, terms: readonly string[]): string {
  const partials: string[] = [];
  for (let start = 0; start < terms.length; start += PARTIAL_TERMS) {
    const partial = `${name}_p${partials.length}`;
    steps.push({
      name: partial,
      formula: terms.slice(start, start + PARTIAL_TERMS).join("+"),
    });
    partials.push(partial);
  }
  return partials.join("+");
}

export type CurveFitScatter = {
  readonly variance: DecimalText;
  readonly standardDeviation: DecimalText;
  readonly points: CurveFitPoint[];
};

export function curveFitScatter(
  engine: MethodEngine,
  points: readonly CurveFitPoint[],
  fit: FitResult,
  calls: EngineCallRecord[],
): CurveFitScatter | null {
  if (fit.fitted.length !== points.length) return null;
  const values: Record<string, DecimalText> = {
    nu: fit.residualDegreesOfFreedom,
  };
  const steps: Steps = [];
  const terms: string[] = [];
  for (const [j, point] of points.entries()) {
    const own = point.ownStandardUncertainty;
    const fitted = fit.fitted[j];
    if (own === undefined || fitted === undefined) return null;
    values[`v${j}`] = fitted.residual;
    values[`u${j}`] = own;
    terms.push(`v${j}^2`);
  }
  steps.push({ name: "s2", formula: `(${summed(steps, "q", terms)})/nu` });
  steps.push({ name: "s", formula: "sqrt(s2)" });
  for (const j of points.keys()) {
    steps.push({ name: `w${j}`, formula: `sqrt(u${j}^2+s2)` });
  }
  const answer = stepValues(engine, { values, steps }, calls);
  const variance = answer?.get("s2");
  const standardDeviation = answer?.get("s");
  if (!answer || variance === undefined || standardDeviation === undefined) {
    return null;
  }
  const refitted: CurveFitPoint[] = [];
  for (const [j, point] of points.entries()) {
    const weight = answer.get(`w${j}`);
    if (weight === undefined) return null;
    refitted.push({ ...point, refitStandardUncertainty: weight });
  }
  return { variance, standardDeviation, points: refitted };
}

function centred(value: DecimalText, center: DecimalText): DecimalText | null {
  const x = toExactDecimal(value);
  const c = toExactDecimal(center);
  return x === null || c === null
    ? null
    : decimalOf(canonicalDecimalText(subtractDecimals(x, c)));
}

function power(name: string, exponent: number): string {
  if (exponent === 0) return "1";
  return exponent === 1 ? name : `${name}^${exponent}`;
}

type Sensitivities = readonly (readonly DecimalText[])[];

function parameterSensitivities(
  fit: FitResult,
  count: number,
): Sensitivities | null {
  const rows: DecimalText[][] = [];
  for (const parameter of fit.parameters) {
    const quantity = fit.quantities?.[parameter.name];
    if (quantity?.uncertainty.kind !== "influences") return null;
    const row: DecimalText[] = [];
    for (let j = 1; j <= count; j += 1) {
      const value = quantity.uncertainty.sensitivities[`y${j}`];
      if (value === undefined) return null;
      row.push(value);
    }
    rows.push(row);
  }
  return rows;
}

function scatterFactors(
  engine: MethodEngine,
  fit: CompiledCurveFit,
  degreesOfFreedom: DecimalText,
  calls: EngineCallRecord[],
): { student: DecimalText; normal: DecimalText } | null {
  const [student, normal] = engine.batch(
    [degreesOfFreedom, "Infinity"].map((nu) => ({
      op: "statistics.coverageFactor" as const,
      input: {
        coverageProbability: fit.coverageProbability,
        degreesOfFreedom: nu,
        degreesOfFreedomRule: "truncated" as const,
      },
    })),
  );
  if (!student || !normal) return null;
  recordCall(calls, "statistics.coverageFactor", student);
  recordCall(calls, "statistics.coverageFactor", normal);
  return student.ok && normal.ok
    ? {
        student: student.result.coverageFactor,
        normal: normal.result.coverageFactor,
      }
    : null;
}

export type ScatterCoverage = {
  readonly studentFactor: DecimalText;
  readonly predictions: CurveFitPredictionResult[];
};

export function withScatterCoverage(
  engine: MethodEngine,
  fit: CompiledCurveFit,
  scatter: CurveFitScatter,
  refitted: FitResult,
  predictions: readonly CurveFitPredictionResult[],
  calls: EngineCallRecord[],
): ScatterCoverage | null {
  const factors = scatterFactors(
    engine,
    fit,
    refitted.residualDegreesOfFreedom,
    calls,
  );
  if (factors === null) return null;
  const values: Record<string, DecimalText> = {
    t: factors.student,
    z: factors.normal,
  };
  const steps: Steps = [];
  const sensitivities = parameterSensitivities(refitted, scatter.points.length);
  const firstPower = fit.intercept ? 0 : 1;
  if (sensitivities !== null) {
    values.s2 = scatter.variance;
    sensitivities.forEach((row, k) =>
      row.forEach((value, j) => {
        values[`a${k}_${j}`] = value;
      }),
    );
    sensitivities.forEach((row, k) =>
      sensitivities.slice(k).forEach((_, offset) => {
        const l = k + offset;
        const name = `m${k}_${l}`;
        steps.push({
          name,
          formula: summed(
            steps,
            name,
            row.map((__, j) => `a${k}_${j}*a${l}_${j}`),
          ),
        });
      }),
    );
  }
  for (const [q, prediction] of predictions.entries()) {
    const factor = prediction.coverageFactor;
    if (factor === undefined) return null;
    if (prediction.standardUncertainty === "0") continue;
    values[`k${q}`] = factor;
    values[`u${q}`] = prediction.standardUncertainty;
    let part = "1";
    if (sensitivities !== null) {
      const x = centred(prediction.x, fit.center);
      if (x === null) return null;
      values[`x${q}`] = x;
      const terms = sensitivities.flatMap((_, k) =>
        sensitivities.slice(k).map((__, offset) => {
          const l = k + offset;
          const product = `${power(`x${q}`, 2 * firstPower + k + l)}*m${k}_${l}`;
          return offset === 0 ? product : `2*${product}`;
        }),
      );
      part = `s2*(${terms.join("+")})/u${q}^2`;
    }
    steps.push({
      name: `f${q}`,
      formula: `sqrt(k${q}^2+(t^2-z^2)*${part})`,
    });
    steps.push({ name: `e${q}`, formula: `f${q}*u${q}` });
  }
  const answer = stepValues(engine, { values, steps }, calls);
  if (answer === null) return null;
  const covered: CurveFitPredictionResult[] = [];
  for (const [q, prediction] of predictions.entries()) {
    if (prediction.standardUncertainty === "0") {
      covered.push(prediction);
      continue;
    }
    const coverageFactor = answer.get(`f${q}`);
    const expandedUncertainty = answer.get(`e${q}`);
    if (coverageFactor === undefined || expandedUncertainty === undefined) {
      return null;
    }
    covered.push({ ...prediction, coverageFactor, expandedUncertainty });
  }
  return { studentFactor: factors.student, predictions: covered };
}
