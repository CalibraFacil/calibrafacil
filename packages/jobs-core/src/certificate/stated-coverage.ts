import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import {
  recordedDeclaredCoverage,
  recordedModelFactorProbability,
  type CertificateJobData,
  type CertificateStatedCoverage,
  type StatedCoverageRow,
  type StatedCoverageTable,
} from "@calibra-facil/certificate-data";
import {
  checkStatedCoverage,
  compareDecimalText,
  isProbabilityText,
  reportGrid,
  type CoverageFactorOf,
  type CoverageFacts,
} from "@calibra-facil/shared/decimal";
import {
  recordedDominantDistribution,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  resultValueOutput,
  type ReportedOutput,
  type ReportedResultSet,
  type ReportedResultSource,
  type RecordedDominantDistribution,
} from "@calibra-facil/shared/measurement-report";
import { isRecord } from "@calibra-facil/shared/record";
import { pointOfRow, tableLabelOf } from "./point-labels";

export type CertificateResultsSource = Pick<
  CertificateJobData,
  "methodSnapshot" | "data" | "results" | "assetSnapshot"
> & { statedCoverage?: CertificateStatedCoverage | null };

export type RowCoverage = CoverageFacts["coverage"];

const PHASE_ORDER = { before: 0, after: 1 } as const;

function phaseRank(phase: ReportedResultSet["phase"]): number {
  return phase === null ? 2 : PHASE_ORDER[phase];
}

export function certificateResultSets(
  job: CertificateResultsSource,
): ReportedResultSet[] {
  const fields = job.methodSnapshot?.dataFields ?? [];
  const fieldRank = (tableKey: string | null) => {
    const index = fields.findIndex((field) => field.key === tableKey);
    return index === -1 ? fields.length : index;
  };
  return reportedResultSets({
    formulas: job.methodSnapshot?.formulas ?? [],
    measurementModels: job.methodSnapshot?.measurementModels ?? [],
  })
    .filter(
      (set) =>
        set.tableKey !== null &&
        set.outputs.expanded_uncertainty?.includeInCertificate === true,
    )
    .sort(
      (a, b) =>
        fieldRank(a.tableKey) - fieldRank(b.tableKey) ||
        phaseRank(a.phase) - phaseRank(b.phase),
    );
}

export function sameResultSet(
  table: Pick<StatedCoverageTable, "tableKey" | "phase">,
  set: Pick<ReportedResultSet, "tableKey" | "phase">,
): boolean {
  return table.tableKey === set.tableKey && table.phase === set.phase;
}

function modelEntryAt(
  output: ReportedOutput,
  source: ReportedResultSource,
  index: number,
): Record<string, unknown> | null {
  const model = source.models.find((entry) => entry.key === output.key);
  if (!model) return null;
  const rows = Array.isArray(model.result) ? model.result : [model.result];
  const row = rows[index];
  return isRecord(row) ? row : null;
}

type RowCoverageFacts = {
  coverage: RowCoverage;
  coverageDegreesOfFreedom?: unknown;
  dominantContribution?: CoverageFacts["dominantContribution"];
};

function degreesOfFreedomRuleOf(
  value: unknown,
): "truncated" | "fractional" | null {
  return value === "truncated" || value === "fractional" ? value : null;
}

function dominantDiagnosticOf(
  entry: Record<string, unknown>,
): CoverageFacts["dominantContribution"] {
  const diagnostics = Array.isArray(entry.diagnostics) ? entry.diagnostics : [];
  for (const diagnostic of diagnostics) {
    if (
      !isRecord(diagnostic) ||
      diagnostic.code !== "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION" ||
      !isRecord(diagnostic.params)
    ) {
      continue;
    }
    const { quantity, distribution } = diagnostic.params;
    if (
      typeof quantity === "string" &&
      (distribution === "rectangular" ||
        distribution === "triangular" ||
        distribution === "uShaped")
    ) {
      return { quantity, distribution };
    }
  }
  return null;
}

function keptStudentOf(
  dominant: RecordedDominantDistribution | null,
): CoverageFacts["dominantContribution"] {
  return dominant !== null &&
    compareDecimalText(
      dominant.studentT.coverageFactor,
      dominant.coverageFactor,
    ) >= 0
    ? { quantity: dominant.quantity, distribution: dominant.distribution }
    : null;
}

export function rowCoverageFactsOf(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  index: number,
): RowCoverageFacts | null {
  const expanded = set.outputs.expanded_uncertainty;
  if (expanded?.source.kind === "model") {
    const source = recordedResultSource(job.results);
    const model = source.models.find((item) => item.key === expanded.key);
    const entry = modelEntryAt(expanded, source, index);
    if (!model || !entry) return null;
    const dominant = recordedDominantDistribution(model, index);
    if (dominant?.taken === "distribution_factor") {
      return {
        coverage: {
          kind: "dominant_distribution",
          probability: dominant.probability,
          distribution: dominant.distribution,
        },
      };
    }
    const probability = entry.coverageProbability;
    if (isProbabilityText(probability)) {
      const rule = degreesOfFreedomRuleOf(model.degreesOfFreedomRule);
      return rule === null
        ? null
        : {
            coverage: {
              kind: "probability",
              probability,
              degreesOfFreedomRule: rule,
            },
            coverageDegreesOfFreedom: entry.coverageDegreesOfFreedom,
            dominantContribution: keptStudentOf(dominant),
          };
    }
    const claimed = recordedModelFactorProbability(job.results, expanded.key);
    return claimed === null
      ? null
      : {
          coverage: { kind: "factor", factor: null, probability: claimed },
          dominantContribution: dominantDiagnosticOf(entry),
        };
  }
  const declared = recordedDeclaredCoverage(job.results);
  return declared === null ? null : { coverage: declared };
}

export function rowCoverageOf(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  index: number,
): RowCoverage | null {
  return rowCoverageFactsOf(job, set, index)?.coverage ?? null;
}

function valuesOf(
  output: ReportedOutput | undefined,
  source: ReportedResultSource,
): Array<string | null> {
  return output ? reportedValues(output, source) : [];
}

type SetCheck = { rows: StatedCoverageRow[]; gaps: CertificateLayoutGap[] };

function checkSet(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  coverageFactorOf: CoverageFactorOf,
): SetCheck {
  const tableKey = set.tableKey ?? "";
  const table = { tableKey, tableLabel: tableLabelOf(job, tableKey) };
  const anchor = resultValueOutput(set);
  if (!anchor || set.ambiguous.length > 0) return { rows: [], gaps: [] };
  const source = recordedResultSource(job.results);
  const outputs = set.outputs;
  const gaps: CertificateLayoutGap[] = [];
  if (!outputs.combined_standard_uncertainty) {
    gaps.push({
      gap: "result_role_undeclared",
      role: "combined_standard_uncertainty",
      ...table,
    });
    return { rows: [], gaps };
  }
  const anchorValues = valuesOf(anchor, source);
  const factors = valuesOf(outputs.coverage_factor, source);
  const combined = valuesOf(outputs.combined_standard_uncertainty, source);
  const expanded = valuesOf(outputs.expanded_uncertainty, source);
  const degrees = valuesOf(outputs.effective_degrees_of_freedom, source);
  const rows: StatedCoverageRow[] = [];
  anchorValues.forEach((_, index) => {
    const facts = rowCoverageFactsOf(job, set, index);
    if (facts === null) {
      gaps.push({ gap: "coverage_unrecorded" });
      return;
    }
    const { coverage } = facts;
    {
      const missing = (
        [
          [
            "coverage_factor",
            coverage.kind === "probability" ? outputs.coverage_factor : true,
          ],
          [
            "effective_degrees_of_freedom",
            outputs.effective_degrees_of_freedom,
          ],
        ] as const
      ).filter(([, output]) => !output);
      for (const [role] of missing) {
        gaps.push({ gap: "result_role_undeclared", role, ...table });
      }
      if (missing.length > 0) return;
    }
    const result = checkStatedCoverage(
      {
        coverage,
        coverageFactor: factors[index] ?? null,
        combinedStandardUncertainty: combined[index] ?? null,
        expandedUncertainty: expanded[index] ?? null,
        effectiveDegreesOfFreedom: degrees[index] ?? null,
        coverageDegreesOfFreedom: facts.coverageDegreesOfFreedom,
        dominantContribution: facts.dominantContribution ?? null,
      },
      coverageFactorOf,
    );
    if (result.ok) {
      rows.push(result.stated);
      return;
    }
    const point = {
      ...table,
      row: index,
      point: pointOfRow(job, tableKey, index, reportGrid(expanded[index])),
    };
    const at = { ...point, phase: set.phase };
    const failure = result.failure;
    switch (failure.relation) {
      case "uncomputed":
        gaps.push({
          gap: "result_role_uncomputed",
          role: failure.role,
          ...point,
        });
        return;
      case "expanded_uncertainty":
        gaps.push({
          gap: "expanded_uncertainty_not_k_times_uc",
          ...at,
          expandedUncertainty: failure.expandedUncertainty,
          coverageFactorTimesCombined: failure.coverageFactorTimesCombined,
        });
        return;
      case "declared_factor":
        gaps.push({
          gap: "coverage_factor_not_declared",
          ...at,
          coverageFactor: failure.coverageFactor,
          declaredFactor: failure.declaredFactor,
        });
        return;
      case "coverage_factor":
        gaps.push({
          gap: "coverage_factor_not_of_probability",
          ...at,
          coverageFactor: failure.coverageFactor,
          expectedCoverageFactor: failure.expectedCoverageFactor,
          probability: failure.probability,
          effectiveDegreesOfFreedom: failure.effectiveDegreesOfFreedom,
        });
        return;
      case "fixed_coverage_factor":
        gaps.push({
          gap: "fixed_coverage_factor_too_small",
          ...at,
          coverageFactor: failure.coverageFactor,
          requiredCoverageFactor: failure.requiredCoverageFactor,
          probability: failure.probability,
          effectiveDegreesOfFreedom: failure.effectiveDegreesOfFreedom,
        });
        return;
      case "fixed_coverage_factor_not_normal":
        gaps.push({
          gap: "fixed_coverage_factor_not_normal",
          ...at,
          coverageFactor: failure.coverageFactor,
          probability: failure.probability,
          quantity: failure.quantity,
          distribution: failure.distribution,
        });
        return;
      case "degrees_of_freedom_below_one":
        gaps.push({
          gap: "degrees_of_freedom_below_one",
          ...at,
          effectiveDegreesOfFreedom: failure.effectiveDegreesOfFreedom,
        });
        return;
    }
  });
  return { rows, gaps };
}

type CertificateCoverageCheck =
  | { ok: true; statedCoverage: CertificateStatedCoverage }
  | { ok: false; gaps: CertificateLayoutGap[] };

function uniqueGaps(gaps: CertificateLayoutGap[]): CertificateLayoutGap[] {
  const seen = new Set<string>();
  return gaps.filter((gap) => {
    const key = JSON.stringify(gap);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function checkCertificateCoverage(
  job: CertificateResultsSource,
  coverageFactorOf: CoverageFactorOf,
): CertificateCoverageCheck {
  const tables: StatedCoverageTable[] = [];
  const gaps: CertificateLayoutGap[] = [];
  for (const set of certificateResultSets(job)) {
    const checked = checkSet(job, set, coverageFactorOf);
    gaps.push(...checked.gaps);
    tables.push({
      tableKey: set.tableKey ?? "",
      phase: set.phase,
      rows: checked.rows,
    });
  }
  return gaps.length > 0
    ? { ok: false, gaps: uniqueGaps(gaps) }
    : { ok: true, statedCoverage: { tables } };
}

export function withStatedCoverage<J extends CertificateResultsSource>(
  job: J,
  coverageFactorOf: CoverageFactorOf,
): { ok: true; job: J } | { ok: false; gaps: CertificateLayoutGap[] } {
  const checked = checkCertificateCoverage(job, coverageFactorOf);
  return checked.ok
    ? { ok: true, job: { ...job, statedCoverage: checked.statedCoverage } }
    : checked;
}
