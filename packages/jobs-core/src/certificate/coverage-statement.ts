import {
  formatDecimalCoverageFactor,
  formatDecimalPercent,
  recordedCoverage,
} from "@calibra-facil/certificate-data";
import {
  certificateMessages,
  fillMessage,
  type CertificateMessages,
} from "@calibra-facil/documents";

export const COVERAGE_UNRECORDED = "coverage_unrecorded";

export type CoverageRowFacts = {
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
};

export type CertificateCoverage =
  | { kind: "probability"; probability: string }
  | { kind: "factor" }
  | { kind: "per_point" };

export type CertificateCoverageResult =
  | { ok: true; coverage: CertificateCoverage }
  | { ok: false; code: typeof COVERAGE_UNRECORDED };

function uniqueNonNull(
  values: ReadonlyArray<string | null | undefined>,
): string[] {
  return [
    ...new Set(
      values.filter(
        (value): value is string => value !== null && value !== undefined,
      ),
    ),
  ];
}

function hasFactor(row: CoverageRowFacts): boolean {
  return row.coverageFactor !== null && row.coverageFactor !== undefined;
}

export function certificateCoverage(
  results: Record<string, unknown> | null | undefined,
  rows: readonly CoverageRowFacts[],
): CertificateCoverageResult {
  const recorded = recordedCoverage(results);
  switch (recorded.kind) {
    case "probability":
    case "factor":
    case "per_point":
      return { ok: true, coverage: recorded };
    case "no_model":
      return rows.length > 0 && rows.every(hasFactor)
        ? { ok: true, coverage: { kind: "factor" } }
        : { ok: false, code: COVERAGE_UNRECORDED };
    case "unreadable":
      return { ok: false, code: COVERAGE_UNRECORDED };
  }
}

function factorOnlyStatement(
  rows: readonly CoverageRowFacts[],
  m: CertificateMessages,
): string {
  const factors = uniqueNonNull(rows.map((row) => row.coverageFactor));
  const [k] = factors;
  return factors.length === 1 && k !== undefined && rows.every(hasFactor)
    ? fillMessage(m.coverageFactorStated, { k })
    : m.coverageFactorPerPoint;
}

export function buildCoverageStatement(params: {
  rows: readonly CoverageRowFacts[];
  coverage: CertificateCoverage;
  messages?: CertificateMessages;
}): string {
  const m = params.messages ?? certificateMessages(null);
  const { coverage } = params;
  if (coverage.kind === "factor") return factorOnlyStatement(params.rows, m);

  const probability =
    coverage.kind === "per_point"
      ? m.coverageProbabilityPerPoint
      : fillMessage(m.coverageProbabilityApproximate, {
          percent: formatDecimalPercent(coverage.probability) ?? "",
        });
  const sentence = (
    template: string,
    values: Record<string, string> = {},
  ): string => fillMessage(template, { ...values, probability });
  const factors = uniqueNonNull(params.rows.map((row) => row.coverageFactor));
  const dofs = uniqueNonNull(
    params.rows.map((row) => row.effectiveDegreesOfFreedom),
  );

  const someMissingFactor = !params.rows.every(hasFactor);
  const someMissingDof = params.rows.some(
    (row) =>
      row.effectiveDegreesOfFreedom === null ||
      row.effectiveDegreesOfFreedom === undefined,
  );

  if (factors.length === 0) {
    return sentence(m.coverageNoFactor);
  }

  if (factors.length > 1 || someMissingFactor) {
    const finiteDof = dofs.some((dof) => dof !== "∞");
    return finiteDof
      ? sentence(m.coveragePerPointStudent)
      : sentence(m.coveragePerPointNormal);
  }

  const [k = ""] = factors;
  if (k === formatDecimalCoverageFactor("2")) {
    return sentence(m.coverageNormal, { k });
  }

  if (dofs.length === 0) {
    return sentence(m.coverageStudent, { k });
  }
  const [dof = ""] = dofs;
  if (dofs.length === 1 && !someMissingDof && dof === "∞") {
    return sentence(m.coverageInfiniteDof, { k });
  }
  if (dofs.length === 1 && !someMissingDof) {
    return sentence(m.coverageStudentDof, { k, dof });
  }
  return sentence(m.coverageStudentPerPointDof, { k });
}
