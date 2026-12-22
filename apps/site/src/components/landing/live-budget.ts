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
const REPEATABILITY = "dI_rep";

export function recordedDivisions(): number[] {
  return EXAMPLE_INPUTS.repeatability.map((reading) =>
    Math.round(
      (reading - EXAMPLE_INPUTS.repeatabilityLoad) / EXAMPLE_INPUTS.resolution,
    ),
  );
}

export function readingText(divisions: number): string {
  return (
    EXAMPLE_INPUTS.repeatabilityLoad +
    divisions * EXAMPLE_INPUTS.resolution
  ).toFixed(DIGITS);
}

const LARGEST_ECCENTRICITY_DIVISIONS = Math.max(
  ...EXAMPLE_INPUTS.eccentricityPositions.map((position) =>
    Math.abs(
      Math.round(
        (position - EXAMPLE_INPUTS.eccentricityCentre) /
          EXAMPLE_INPUTS.resolution,
      ),
    ),
  ),
);

function eccentricityHalfWidth(point: ExamplePoint): number {
  return (
    (point.indication *
      LARGEST_ECCENTRICITY_DIVISIONS *
      EXAMPLE_INPUTS.resolution) /
    (2 * EXAMPLE_INPUTS.eccentricityLoad)
  );
}

export function recordedResult(point: ExamplePoint): PointResult {
  const resolution = (EXAMPLE_INPUTS.resolution / Math.sqrt(12)) * MG_PER_G;
  return {
    components: {
      [REPEATABILITY]: point.uRepeatability,
      dI_dig0: resolution,
      dI_digL: resolution,
      dI_ecc: (eccentricityHalfWidth(point) / Math.sqrt(3)) * MG_PER_G,
      m_ref:
        (point.standardExpanded / EXAMPLE_INPUTS.standardCoverageFactor) *
        MG_PER_G,
      dm_B: point.buoyancy * MG_PER_G,
      dm_D: (point.drift / Math.sqrt(3)) * MG_PER_G,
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
      observations: divisions.map(readingText),
    }).sampleStandardDeviation,
    dI_dig0: standard({ kind: "rectangular", halfWidth: halfDivision }),
    dI_digL: standard({ kind: "rectangular", halfWidth: halfDivision }),
    dI_ecc: standard({
      kind: "rectangular",
      halfWidth: String(eccentricityHalfWidth(point)),
    }),
    m_ref: standard({
      kind: "normal",
      expandedUncertainty: String(point.standardExpanded),
      coverageFactor: String(EXAMPLE_INPUTS.standardCoverageFactor),
    }),
    dm_B: String(point.buoyancy),
    dm_D: standard({ kind: "rectangular", halfWidth: String(point.drift) }),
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
    degreesOfFreedom: welch.effectiveDegreesOfFreedom,
    degreesOfFreedomRule: "truncated",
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
