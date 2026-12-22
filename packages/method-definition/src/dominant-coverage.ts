import { compareDecimalText } from "@calibra-facil/shared/decimal";

export type DominantDistributionKind = "rectangular" | "triangular" | "uShaped";

export const DOMINANT_COVERAGE_TOLERANCE = "0.005";

export const DOMINANT_RATIO_LIMITS: Readonly<
  Record<DominantDistributionKind, Readonly<Record<string, string>>>
> = {
  rectangular: {
    "0.95": "0.125",
    "0.9545": "0.114",
    "0.99": "0.0424",
    "0.9973": "0.0281",
  },
  triangular: {
    "0.95": "0.3",
    "0.9545": "0.3",
    "0.99": "0.281",
    "0.9973": "0.264",
  },
  uShaped: {
    "0.95": "0.0214",
    "0.9545": "0.0181",
    "0.99": "0.00193",
    "0.9973": "0.000585",
  },
};

export function dominantRatioLimit(
  distribution: DominantDistributionKind,
  probability: string,
): string | null {
  const limits = DOMINANT_RATIO_LIMITS[distribution];
  for (const [tabulated, limit] of Object.entries(limits)) {
    if (compareDecimalText(tabulated, probability) === 0) return limit;
  }
  return null;
}

export function dominantFactorAdmitted(
  distribution: DominantDistributionKind,
  probability: string,
  ratio: string,
): boolean {
  const limit = dominantRatioLimit(distribution, probability);
  return limit !== null && compareDecimalText(ratio, limit) <= 0;
}
