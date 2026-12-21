import { recordedCoverage } from "@calibra-facil/certificate-data";
import {
  approximateCoveragePercent,
  REPORTED_DEGREES_OF_FREEDOM_CAP,
} from "@calibra-facil/shared/decimal";
import {
  certificateMessages,
  fillMessage,
  type CertificateMessages,
} from "@calibra-facil/documents";

const COVERAGE_UNRECORDED = "coverage_unrecorded";

const INFINITE_DOF = "∞";

const ABOVE_CAP_PREFIX = ">";

type DominantDistribution = "rectangular" | "triangular" | "uShaped";

export type CoverageRowFacts = {
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
  dominantDistribution?: DominantDistribution;
  dominantKeptStudent?: DominantDistribution;
};

export type CertificateCoverage =
  | { kind: "probability"; probability: string }
  | { kind: "factor"; probability: string }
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
): CertificateCoverageResult {
  const recorded = recordedCoverage(results);
  switch (recorded.kind) {
    case "probability":
    case "factor":
    case "per_point":
      return { ok: true, coverage: recorded };
    case "no_model":
    case "unreadable":
      return { ok: false, code: COVERAGE_UNRECORDED };
  }
}

function fixedFactorStatement(
  rows: readonly CoverageRowFacts[],
  probability: string,
  m: CertificateMessages,
): string {
  const percent = approximateCoveragePercent(probability) ?? "";
  const factors = uniqueNonNull(rows.map((row) => row.coverageFactor));
  const [k] = factors;
  return factors.length === 1 && k !== undefined && rows.every(hasFactor)
    ? fillMessage(m.coverageFactorStated, { k, percent })
    : fillMessage(m.coverageFactorPerPoint, { percent });
}

export function buildCoverageStatement(params: {
  rows: readonly CoverageRowFacts[];
  coverage: CertificateCoverage;
  messages?: CertificateMessages;
  statesEvaluationGuide?: boolean;
}): string {
  const m = params.messages ?? certificateMessages(null);
  const { coverage } = params;
  if (coverage.kind === "factor") {
    return fixedFactorStatement(params.rows, coverage.probability, m);
  }
  const dominantRows = params.rows.filter((row) => row.dominantDistribution);
  const statement =
    dominantRows.length > 0
      ? dominantStatement(params.rows, dominantRows, coverage, m)
      : effectiveDegreesStatement(params.rows, coverage, m);
  const kept = params.rows.find((row) => row.dominantKeptStudent);
  const keptNote =
    kept?.dominantKeptStudent && coverage.kind === "probability"
      ? fillMessage(m.coverageDominantKeptStudent, {
          distribution: distributionName(kept.dominantKeptStudent, m),
          percent: approximateCoveragePercent(coverage.probability) ?? "",
        })
      : null;
  return [
    statement,
    keptNote,
    params.statesEvaluationGuide === true ? m.coverageEvaluationGuide : null,
  ]
    .filter((part): part is string => part !== null)
    .join(" ");
}

function distributionName(
  distribution: DominantDistribution,
  m: CertificateMessages,
): string {
  switch (distribution) {
    case "rectangular":
      return m.distributionRectangular;
    case "triangular":
      return m.distributionTriangular;
    case "uShaped":
      return m.distributionUShaped;
  }
}

function dominantStatement(
  rows: readonly CoverageRowFacts[],
  dominantRows: readonly CoverageRowFacts[],
  coverage: Exclude<CertificateCoverage, { kind: "factor" }>,
  m: CertificateMessages,
): string {
  const probability =
    coverage.kind === "per_point"
      ? m.coverageProbabilityPerPoint
      : fillMessage(m.coverageProbabilityApproximate, {
          percent: approximateCoveragePercent(coverage.probability) ?? "",
        });
  const distributions = uniqueNonNull(
    dominantRows.map((row) => row.dominantDistribution),
  );
  const factors = uniqueNonNull(rows.map((row) => row.coverageFactor));
  const [distribution] = distributions;
  const [k] = factors;
  if (
    dominantRows.length === rows.length &&
    distributions.length === 1 &&
    factors.length === 1 &&
    distribution !== undefined &&
    k !== undefined
  ) {
    return fillMessage(m.coverageDominantDistribution, {
      k,
      distribution: distributionName(
        distribution === "rectangular" ||
          distribution === "triangular" ||
          distribution === "uShaped"
          ? distribution
          : "rectangular",
        m,
      ),
      probability,
    });
  }
  return fillMessage(m.coverageDominantPerPoint, { probability });
}

function effectiveDegreesStatement(
  rows: readonly CoverageRowFacts[],
  coverage: Exclude<CertificateCoverage, { kind: "factor" }>,
  m: CertificateMessages,
): string {
  const probability =
    coverage.kind === "per_point"
      ? m.coverageProbabilityPerPoint
      : fillMessage(m.coverageProbabilityApproximate, {
          percent: approximateCoveragePercent(coverage.probability) ?? "",
        });
  const sentence = (
    template: string,
    values: Record<string, string> = {},
  ): string => fillMessage(template, { ...values, probability });
  const factors = uniqueNonNull(rows.map((row) => row.coverageFactor));
  const dofs = uniqueNonNull(rows.map((row) => row.effectiveDegreesOfFreedom));
  const everyDofInfinite =
    dofs.length > 0 && dofs.every((dof) => dof === INFINITE_DOF);

  const [k] = factors;
  if (factors.length !== 1 || k === undefined) {
    return everyDofInfinite
      ? sentence(m.coveragePerPointNormal)
      : sentence(m.coveragePerPointStudent);
  }
  const [dof] = dofs;
  if (dofs.length !== 1 || dof === undefined) {
    return sentence(m.coverageStudentPerPointDof, { k });
  }
  if (dof === INFINITE_DOF) return sentence(m.coverageInfiniteDof, { k });
  if (dof.startsWith(ABOVE_CAP_PREFIX)) {
    return sentence(m.coverageStudentDofAbove, {
      k,
      cap: String(REPORTED_DEGREES_OF_FREEDOM_CAP),
    });
  }
  return sentence(m.coverageStudentDof, { k, dof });
}
