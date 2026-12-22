import type {
  DecimalText,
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
  CurveFitResult,
  EngineCallRecord,
} from "./types";

const PARTIAL_TERMS = 32;
const MAX_STEPS = 4096;
const MAX_VALUES = 16384;

type SharedPoint = {
  x: DecimalText;
  u: DecimalText;
  f: DecimalText;
  w?: DecimalText;
};

function centred(value: DecimalText, center: DecimalText): DecimalText | null {
  const x = toExactDecimal(value);
  const c = toExactDecimal(center);
  if (x === null || c === null) return null;
  return decimalOf(canonicalDecimalText(subtractDecimals(x, c))) ?? null;
}

function sharedPoints(result: CurveFitResult, center: DecimalText) {
  const points: SharedPoint[] = [];
  for (const point of result.points) {
    if (
      point.standardUncertainty === undefined ||
      point.sharedVariance === undefined
    ) {
      return null;
    }
    const x = centred(point.x, center);
    if (x === null) return null;
    points.push({
      x,
      u: point.standardUncertainty,
      f: point.sharedVariance,
      ...(point.refitStandardUncertainty === undefined
        ? {}
        : { w: point.refitStandardUncertainty }),
    });
  }
  return points;
}

function power(name: string, exponent: number): string {
  if (exponent === 0) return "1";
  return exponent === 1 ? name : `${name}^${exponent}`;
}

function sensitivityRequest(
  points: readonly SharedPoint[],
  result: CurveFitResult,
): FormulaEvaluateStepsInput {
  const values: Record<string, DecimalText> = {};
  const steps: { name: string; formula: string }[] = [];
  points.forEach((point, j) => {
    values[`x${j}`] = point.x;
    values[`u${j}`] = point.u;
    values[`f${j}`] = point.f;
    if (point.w !== undefined) values[`w${j}`] = point.w;
  });
  const powers = result.parameters.map((parameter) => parameter.power);
  result.covariance.forEach((row, i) =>
    row.forEach((cell, m) => {
      values[`c${i}_${m}`] = cell;
    }),
  );
  powers.forEach((exponent, m) => {
    const terms = points.map((point, j) =>
      point.w === undefined
        ? `${power(`x${j}`, exponent)}*sqrt(f${j})/u${j}`
        : `${power(`x${j}`, exponent)}*u${j}*sqrt(f${j})/w${j}^2`,
    );
    const partials: string[] = [];
    for (let start = 0; start < terms.length; start += PARTIAL_TERMS) {
      const name = `t${m}_${partials.length}`;
      steps.push({
        name,
        formula: terms.slice(start, start + PARTIAL_TERMS).join("+"),
      });
      partials.push(name);
    }
    steps.push({ name: `t${m}`, formula: partials.join("+") });
  });
  powers.forEach((_, i) => {
    steps.push({
      name: `g${i}`,
      formula: powers.map((__, m) => `c${i}_${m}*t${m}`).join("+"),
    });
  });
  powers.forEach((_, i) => {
    steps.push({ name: `p${i}`, formula: `sqrt(c${i}_${i}+g${i}^2)` });
  });
  powers.forEach((_, i) =>
    powers.forEach((__, m) => {
      steps.push({ name: `v${i}_${m}`, formula: `c${i}_${m}+g${i}*g${m}` });
      steps.push({
        name: `r${i}_${m}`,
        formula: `(c${i}_${m}+g${i}*g${m})/(p${i}*p${m})`,
      });
    }),
  );
  return { values, steps };
}

function predictionRequests(
  result: CurveFitResult,
  center: DecimalText,
  sensitivities: readonly DecimalText[] | null,
  chunk: number,
): FormulaEvaluateStepsInput[] | null {
  const powers = result.parameters.map((parameter) => parameter.power);
  const base: Record<string, DecimalText> = {};
  sensitivities?.forEach((value, i) => {
    base[`g${i}`] = value;
  });
  const requests: FormulaEvaluateStepsInput[] = [];
  for (let start = 0; start < result.predictions.length; start += chunk) {
    const values: Record<string, DecimalText> = { ...base };
    const steps: { name: string; formula: string }[] = [];
    for (const [offset, prediction] of result.predictions
      .slice(start, start + chunk)
      .entries()) {
      const q = start + offset;
      const x = centred(prediction.x, center);
      if (x === null) return null;
      values[`px${q}`] = x;
      values[`ps${q}`] = prediction.standardUncertainty;
      steps.push({
        name: `pd${q}`,
        formula: powers
          .map((exponent, i) => `${power(`px${q}`, exponent)}*g${i}`)
          .join("+"),
      });
      steps.push({ name: `pu${q}`, formula: `sqrt(ps${q}^2+pd${q}^2)` });
      if (prediction.coverageFactor !== undefined) {
        values[`pk${q}`] = prediction.coverageFactor;
        steps.push({ name: `pe${q}`, formula: `pk${q}*pu${q}` });
      }
    }
    requests.push({ values, steps });
  }
  return requests;
}

export function stepValues(
  outcome: ReturnType<MethodEngine["batch"]>[number] | undefined,
  calls: EngineCallRecord[],
): Map<string, DecimalText> | null {
  if (!outcome?.ok || !("steps" in outcome.result)) return null;
  calls.push({
    op: "formula.evaluateSteps",
    inputFingerprint: outcome.result.inputFingerprint,
    resultFingerprint: outcome.result.resultFingerprint,
  });
  const values = new Map<string, DecimalText>();
  for (const step of outcome.result.steps) {
    if (!("value" in step)) return null;
    values.set(step.name, step.value);
  }
  return values;
}

export function sharedCorrelationApplies(
  fit: CompiledCurveFit,
  result: CurveFitResult,
): boolean {
  return (
    fit.uncertainty === "stated" &&
    fit.sharedQuantities.length > 0 &&
    result.points.length > 0 &&
    result.points.every(
      (point) =>
        point.standardUncertainty !== undefined &&
        point.sharedVariance !== undefined,
    )
  );
}

export function withSharedCorrelation(
  engine: MethodEngine,
  fit: CompiledCurveFit,
  result: CurveFitResult,
  calls: EngineCallRecord[],
): CurveFitResult | null {
  const points = sharedPoints(result, fit.center);
  if (points === null) return null;
  const count = result.parameters.length;
  const sensitivityInput = sensitivityRequest(points, result);
  const together = predictionRequests(
    result,
    fit.center,
    null,
    Math.max(result.predictions.length, 1),
  );
  const single =
    together !== null && together.length <= 1
      ? {
          values: { ...sensitivityInput.values, ...together[0]?.values },
          steps: [...sensitivityInput.steps, ...(together[0]?.steps ?? [])],
        }
      : null;
  const fitsOne =
    single !== null &&
    single.steps.length <= MAX_STEPS &&
    Object.keys(single.values).length <= MAX_VALUES;
  const [first] = engine.batch([
    {
      op: "formula.evaluateSteps",
      input: fitsOne && single !== null ? single : sensitivityInput,
    },
  ]);
  const sensitivity = stepValues(first, calls);
  if (sensitivity === null) return null;
  const g: DecimalText[] = [];
  for (let i = 0; i < count; i += 1) {
    const value = sensitivity.get(`g${i}`);
    if (value === undefined) return null;
    g.push(value);
  }
  const predicted = new Map<string, DecimalText>(fitsOne ? sensitivity : []);
  if (!fitsOne) {
    const requests = predictionRequests(
      result,
      fit.center,
      g,
      Math.floor((MAX_STEPS - 1) / 3),
    );
    if (requests === null) return null;
    const outcomes =
      requests.length === 0
        ? []
        : engine.batch(
            requests.map((input) => ({
              op: "formula.evaluateSteps" as const,
              input,
            })),
          );
    for (const outcome of outcomes) {
      const values = stepValues(outcome, calls);
      if (values === null) return null;
      for (const [name, value] of values) predicted.set(name, value);
    }
  }
  const parameters = result.parameters.map((parameter, i) => {
    const combined = sensitivity.get(`p${i}`);
    return combined === undefined
      ? null
      : {
          ...parameter,
          standardUncertainty: combined,
          fitStandardUncertainty: parameter.standardUncertainty,
        };
  });
  const predictions = result.predictions.map((prediction, q) => {
    const combined = predicted.get(`pu${q}`);
    const expanded = predicted.get(`pe${q}`);
    if (combined === undefined) return null;
    if (prediction.coverageFactor !== undefined && expanded === undefined) {
      return null;
    }
    return {
      ...prediction,
      standardUncertainty: combined,
      fitStandardUncertainty: prediction.standardUncertainty,
      ...(expanded === undefined
        ? {}
        : {
            expandedUncertainty: expanded,
            ...(prediction.expandedUncertainty === undefined
              ? {}
              : { fitExpandedUncertainty: prediction.expandedUncertainty }),
          }),
    };
  });
  const covariance: DecimalText[][] = [];
  const correlation: (DecimalText | null)[][] = [];
  for (let i = 0; i < count; i += 1) {
    const covarianceRow: DecimalText[] = [];
    const correlationRow: (DecimalText | null)[] = [];
    for (let m = 0; m < count; m += 1) {
      const value = sensitivity.get(`v${i}_${m}`);
      if (value === undefined) return null;
      covarianceRow.push(value);
      correlationRow.push(sensitivity.get(`r${i}_${m}`) ?? null);
    }
    covariance.push(covarianceRow);
    correlation.push(correlationRow);
  }
  if (
    parameters.some((parameter) => parameter === null) ||
    predictions.some((prediction) => prediction === null)
  ) {
    return null;
  }
  return {
    ...result,
    parameters: parameters.flatMap((parameter) =>
      parameter === null ? [] : [parameter],
    ),
    predictions: predictions.flatMap((prediction) =>
      prediction === null ? [] : [prediction],
    ),
    covariance,
    correlation,
    fitCovariance: result.covariance,
    sharedSensitivity: g,
  };
}
