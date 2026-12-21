import {
  fillMessage,
  type CertificateConformity,
  type CertificateMessages,
} from "@calibra-facil/documents";
import {
  recordedConformity,
  type ConformityPoint,
  type ConformityRecord,
  type ConformityTable,
  type PointDecision,
} from "@calibra-facil/shared/decision-rule";
import {
  formatConformancePercent,
  formatCoveragePercent,
  localizeDecimalText,
  reportGrid,
} from "@calibra-facil/shared/decimal";
import {
  pointColumnUnitOf,
  reportedPointLabel,
  resultValueOutput,
  type ReportedResultSet,
} from "@calibra-facil/shared/measurement-report";
import { formatList } from "@calibra-facil/shared/format";
import type { CertificateResultsSource } from "./stated-coverage";
import { assetResolutionIn, tableFieldOf, tableRowsOf } from "./point-labels";

const OUTCOME_ORDER: readonly PointDecision[] = [
  "pass",
  "conditional_pass",
  "conditional_fail",
  "fail",
  "undetermined",
];

function outcomeLabel(decision: PointDecision, m: CertificateMessages): string {
  switch (decision) {
    case "pass":
      return m.conformityOutcomePass;
    case "conditional_pass":
      return m.conformityOutcomeConditionalPass;
    case "conditional_fail":
      return m.conformityOutcomeConditionalFail;
    case "fail":
      return m.conformityOutcomeFail;
    case "undetermined":
      return m.conformityOutcomeUndetermined;
  }
}

type LabelledPoint = { point: ConformityPoint; label: string };

function pointLabels(
  job: CertificateResultsSource,
  table: ConformityTable,
  m: CertificateMessages,
): LabelledPoint[] {
  const field = tableFieldOf(job, table.tableKey);
  const rows = tableRowsOf(job, table.tableKey);
  const fallbackResolution = assetResolutionIn(job, pointColumnUnitOf(field));
  return table.points.map((point) => ({
    point,
    label:
      reportedPointLabel(field, rows[point.row], {
        grid: reportGrid(point.expandedUncertainty),
        fallbackResolution,
      }) ?? fillMessage(m.pointFallback, { n: point.row + 1 }),
  }));
}

function verdictText(
  labelled: readonly LabelledPoint[],
  m: CertificateMessages,
): string {
  if (labelled.every(({ point }) => point.decision === "pass")) {
    return m.conformityVerdictAll;
  }
  return OUTCOME_ORDER.flatMap((decision) => {
    const at = labelled
      .filter(({ point }) => point.decision === decision)
      .map(({ label }) => label);
    return at.length === 0
      ? []
      : [
          fillMessage(m.conformityOutcomeAt, {
            outcome: outcomeLabel(decision, m),
            points: formatList(at),
          }),
        ];
  }).join(m.conformityListSeparator);
}

function multiplierText(record: ConformityRecord): string {
  return record.rule.kind === "simple_acceptance"
    ? "0"
    : localizeDecimalText(record.rule.guardBand.multiplier);
}

function ruleText(record: ConformityRecord, m: CertificateMessages): string {
  const multiplier = multiplierText(record);
  const sentences = [
    record.rule.kind === "simple_acceptance"
      ? m.conformityRuleSimple
      : fillMessage(
          record.rule.kind === "guarded_acceptance"
            ? m.conformityRuleGuardedAcceptance
            : record.rule.kind === "guarded_rejection"
              ? m.conformityRuleGuardedRejection
              : m.conformityRuleNonBinary,
          { multiplier },
        ),
  ];
  if (
    record.rule.kind !== "simple_acceptance" &&
    record.rule.guardBand.basis === "customer_agreed"
  ) {
    sentences.push(m.conformityRuleCustomerAgreed);
  }
  if (record.ilacBound !== null) {
    sentences.push(
      record.claimHolds
        ? fillMessage(
            record.risk === "false_reject"
              ? m.conformityRiskFalseReject
              : m.conformityRiskFalseAccept,
            { bound: formatCoveragePercent(record.ilacBound) ?? "" },
          )
        : m.conformityRiskNotClaimed,
    );
  }
  return sentences.join(" ");
}

export function statesConformanceProbability(
  record: ConformityRecord,
): boolean {
  return (
    record.rule.conformanceProbabilityOnCertificate ||
    (record.ilacBound !== null && !record.claimHolds)
  );
}

function probabilityText(
  labelled: readonly LabelledPoint[],
  m: CertificateMessages,
): string | null {
  const entries = labelled.flatMap(({ point, label }) => {
    const percent = formatConformancePercent(point.conformanceProbability);
    return percent === null
      ? []
      : [fillMessage(m.conformanceProbabilityAt, { point: label, percent })];
  });
  return entries.length === 0
    ? null
    : `${entries.join(m.conformityListSeparator)}. ${m.conformanceProbabilityBasis}`;
}

export function buildConformityStatement(
  job: CertificateResultsSource,
  sets: readonly ReportedResultSet[],
  titleOf: (set: ReportedResultSet) => string,
  m: CertificateMessages,
): CertificateConformity | null {
  const record = recordedConformity(job.results);
  const specification = record?.rule.specification.trim() ?? "";
  if (record === null || specification === "") return null;
  const printed = sets.flatMap((set) => {
    const table = record.tables.find(
      (candidate) =>
        candidate.tableKey === (set.tableKey ?? "") &&
        candidate.phase === set.phase &&
        candidate.points.length > 0,
    );
    return table ? [{ set, table }] : [];
  });
  if (printed.length === 0) return null;
  const labelled = printed.flatMap(({ table }) => pointLabels(job, table, m));
  const appliesTo = printed
    .map(({ set, table }) =>
      fillMessage(m.conformityAppliesTo, {
        result: resultValueOutput(set)?.label ?? table.valueKey,
        table: titleOf(set),
        points: formatList(
          pointLabels(job, table, m).map(({ label }) => label),
        ),
      }),
    )
    .join(m.conformityListSeparator);
  const probabilities = statesConformanceProbability(record)
    ? probabilityText(labelled, m)
    : null;
  return {
    verdict: verdictText(labelled, m),
    appliesTo,
    specification,
    decisionRule: ruleText(record, m),
    ...(probabilities === null
      ? {}
      : { conformanceProbability: probabilities }),
  };
}
