import type {
  DecimalText,
  FormulaEvaluateStepsInput,
} from "@calibra-facil/math-engine";

import { stepValues } from "./curve-fit-shared";
import type { MethodEngine } from "./engine";
import type { CurveFitPoint, CurveFitResult, EngineCallRecord } from "./types";

const PARTIAL_TERMS = 32;

export type CurveFitScatter = {
  readonly standardDeviation: DecimalText;
  readonly points: CurveFitPoint[];
};

function scatterRequest(
  result: CurveFitResult,
): FormulaEvaluateStepsInput | null {
  const fitted = result.predictions.filter((prediction) => prediction.atPoint);
  if (fitted.length !== result.points.length) return null;
  const values: Record<string, DecimalText> = {
    nu: result.residualDegreesOfFreedom,
  };
  const steps: { name: string; formula: string }[] = [];
  const terms: string[] = [];
  for (const [j, point] of result.points.entries()) {
    const prediction = fitted[j];
    if (prediction === undefined || point.standardUncertainty === undefined) {
      return null;
    }
    values[`y${j}`] = point.y;
    values[`f${j}`] = prediction.value;
    values[`u${j}`] = point.standardUncertainty;
    terms.push(`(f${j}-y${j})^2`);
  }
  const partials: string[] = [];
  for (let start = 0; start < terms.length; start += PARTIAL_TERMS) {
    const name = `q${partials.length}`;
    steps.push({
      name,
      formula: terms.slice(start, start + PARTIAL_TERMS).join("+"),
    });
    partials.push(name);
  }
  steps.push({ name: "s2", formula: `(${partials.join("+")})/nu` });
  steps.push({ name: "s", formula: "sqrt(s2)" });
  for (const j of result.points.keys()) {
    steps.push({ name: `w${j}`, formula: `sqrt(u${j}^2+s2)` });
  }
  return { values, steps };
}

export function curveFitScatter(
  engine: MethodEngine,
  result: CurveFitResult,
  calls: EngineCallRecord[],
): CurveFitScatter | null {
  const input = scatterRequest(result);
  if (input === null) return null;
  const [outcome] = engine.batch([{ op: "formula.evaluateSteps", input }]);
  const values = stepValues(outcome, calls);
  const standardDeviation = values?.get("s");
  if (values === null || standardDeviation === undefined) return null;
  const points: CurveFitPoint[] = [];
  for (const [j, point] of result.points.entries()) {
    const weight = values.get(`w${j}`);
    if (weight === undefined) return null;
    points.push({ ...point, refitStandardUncertainty: weight });
  }
  return { standardDeviation, points };
}
