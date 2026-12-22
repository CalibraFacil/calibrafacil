import type { MathEngine } from "@calibra-facil/math-engine";

import {
  BUDGET,
  COVERAGE_PROBABILITY,
  EXAMPLE_INPUTS,
  REPEATABILITY_DOF,
  type ExamplePoint,
} from "./calibration-example";

export type PointResult = {
  components: Readonly<Record<string, number>>;
  uc: number;
  veff: number;
  k: number;
  expanded: number;
};

export const MAX_DIVISIONS = 5;

const MG_PER_G = 1000;
const DIGITS = 4;
const REPEATABILITY = "u_repetibilidade";

export function recordedDivisions(point: ExamplePoint): number[] {
  return point.repeatability.map((reading) =>
    Math.round((reading - point.nominal) / EXAMPLE_INPUTS.resolution),
  );
}

export function readingText(point: ExamplePoint, divisions: number): string {
  return (point.nominal + divisions * EXAMPLE_INPUTS.resolution).toFixed(
    DIGITS,
  );
}

function eccentricityHalfWidth(point: ExamplePoint): number {
  return (
    (point.indication * point.eccentricity) /
    (2 * EXAMPLE_INPUTS.eccentricityLoad)
  );
}

export function recordedResult(point: ExamplePoint): PointResult {
  const resolution = (EXAMPLE_INPUTS.resolution / Math.sqrt(12)) * MG_PER_G;
  return {
    components: {
      [REPEATABILITY]: point.uRepeatability,
      u_res_zero: resolution,
      u_res_carga: resolution,
      u_excentricidade:
        (eccentricityHalfWidth(point) / Math.sqrt(3)) * MG_PER_G,
      u_referencia:
        (point.standardExpanded / EXAMPLE_INPUTS.standardCoverageFactor) *
        MG_PER_G,
      u_empuxo: point.buoyancy * MG_PER_G,
      u_deriva: point.drift * MG_PER_G,
    },
    uc: point.uc,
    veff: point.veff,
    k: point.k,
    expanded: point.expanded,
  };
}

export function recompute(
  engine: MathEngine,
  point: ExamplePoint,
  divisions: readonly number[],
): PointResult {
  const halfDivision = String(EXAMPLE_INPUTS.resolution / 2);
  const standard = (source: Parameters<MathEngine["typeB"]>[0]): string =>
    engine.typeB(source).standardUncertainty;

  const grams: Record<string, string> = {
    [REPEATABILITY]: engine.typeA({
      observations: divisions.map((count) => readingText(point, count)),
    }).sampleStandardDeviation,
    u_res_zero: standard({ kind: "rectangular", halfWidth: halfDivision }),
    u_res_carga: standard({ kind: "rectangular", halfWidth: halfDivision }),
    u_excentricidade:
      point.eccentricity === 0
        ? "0"
        : standard({
            kind: "rectangular",
            halfWidth: String(eccentricityHalfWidth(point)),
          }),
    u_referencia: standard({
      kind: "normal",
      expandedUncertainty: String(point.standardExpanded),
      coverageFactor: String(EXAMPLE_INPUTS.standardCoverageFactor),
    }),
    u_empuxo: String(point.buoyancy),
    u_deriva: String(point.drift),
  };

  const contributing = BUDGET.filter(
    ({ key }) => Number(grams[key] ?? 0) !== 0,
  );
  const welch = engine.welchSatterthwaite({
    terms: Object.fromEntries(
      contributing.map(({ key }) => [
        key,
        key === REPEATABILITY
          ? {
              scaledUncertainty: grams[key] ?? "0",
              degreesOfFreedom: String(REPEATABILITY_DOF),
            }
          : { scaledUncertainty: grams[key] ?? "0" },
      ]),
    ),
  });
  const veff = Number(welch.effectiveDegreesOfFreedom);
  const { coverageFactor } = engine.coverageFactor({
    coverageProbability: String(COVERAGE_PROBABILITY),
    degreesOfFreedom: Number.isFinite(veff)
      ? String(Math.floor(veff))
      : "Infinity",
  });
  const expanded = engine.evaluateFormula({
    formula: "k * sqrt(variance)",
    values: { k: coverageFactor, variance: welch.combinedVariance },
  }).value;

  return {
    components: Object.fromEntries(
      Object.entries(grams).map(([key, value]) => [
        key,
        Number(value) * MG_PER_G,
      ]),
    ),
    uc: Math.sqrt(Number(welch.combinedVariance)) * MG_PER_G,
    veff,
    k: Number(coverageFactor),
    expanded: Number(expanded) * MG_PER_G,
  };
}

let loading: Promise<MathEngine> | null = null;

export function loadEngine(): Promise<MathEngine> {
  loading ??= import("@calibra-facil/math-engine")
    .then((module) => module.loadMathEngine())
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
