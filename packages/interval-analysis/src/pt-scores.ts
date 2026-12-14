export type PtScoreType = "en" | "z" | "z_prime" | "zeta";

export type PtScoreVerdict = "satisfactory" | "questionable" | "unsatisfactory";

export function zScore(
  labValue: number,
  assignedValue: number,
  sigmaPt: number,
): number | null {
  if (!(sigmaPt > 0)) return null;
  return (labValue - assignedValue) / sigmaPt;
}

export function zPrimeScore(
  labValue: number,
  assignedValue: number,
  sigmaPt: number,
  assignedValueUncertainty: number,
): number | null {
  const denom = Math.sqrt(
    sigmaPt * sigmaPt + assignedValueUncertainty * assignedValueUncertainty,
  );
  if (!(denom > 0)) return null;
  return (labValue - assignedValue) / denom;
}

export function zetaScore(
  labValue: number,
  assignedValue: number,
  labStandardUncertainty: number,
  assignedStandardUncertainty: number,
): number | null {
  const denom = Math.sqrt(
    labStandardUncertainty * labStandardUncertainty +
      assignedStandardUncertainty * assignedStandardUncertainty,
  );
  if (!(denom > 0)) return null;
  return (labValue - assignedValue) / denom;
}

export function enScore(
  labValue: number,
  referenceValue: number,
  labExpandedUncertainty: number,
  referenceExpandedUncertainty: number,
): number | null {
  const denom = Math.sqrt(
    labExpandedUncertainty * labExpandedUncertainty +
      referenceExpandedUncertainty * referenceExpandedUncertainty,
  );
  if (!(denom > 0)) return null;
  return (labValue - referenceValue) / denom;
}

export function classifyScore(
  type: PtScoreType,
  score: number,
): PtScoreVerdict {
  if (!Number.isFinite(score)) return "unsatisfactory";
  const abs = Math.abs(score);
  if (type === "en") {
    return abs <= 1 ? "satisfactory" : "unsatisfactory";
  }
  if (abs <= 2) return "satisfactory";
  if (abs < 3) return "questionable";
  return "unsatisfactory";
}
