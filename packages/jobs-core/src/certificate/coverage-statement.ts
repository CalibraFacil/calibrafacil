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

export type CoverageRowFacts = {
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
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
  const statement = effectiveDegreesStatement(params.rows, coverage, m);
  return params.statesEvaluationGuide === true
    ? `${statement} ${m.coverageEvaluationGuide}`
    : statement;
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
