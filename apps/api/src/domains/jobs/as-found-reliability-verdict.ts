import {
  type DecisionRuleKind,
  type PointDecision,
  decidePoint,
  isNonConformingDecision,
} from "@calibra-facil/shared/decision-rule";
import {
  canonicalDecimalText,
  readReportValue,
  signOfDecimal,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";
import {
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  type ReportedMethodLike,
} from "@calibra-facil/shared/measurement-report";

type AsFoundConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type AsFoundReliabilityVerdict = {
  conformity: AsFoundConformity;
  pointsTotal: number;
  pointsWithin: number;
  margins: number[];
  decisionRule: DecisionRuleKind | "undeclared";
  decisions: PointDecision[];
};

function decimalValues(values: ReadonlyArray<string | null>): ExactDecimal[] {
  return values.flatMap((value) => {
    const parsed = readReportValue(value);
    return parsed === null ? [] : [parsed];
  });
}

export function buildAsFoundReliabilityVerdict(input: {
  results: Record<string, unknown> | null | undefined;
  method: ReportedMethodLike | null | undefined;
  decisionRule?: DecisionRuleKind | null;
}): AsFoundReliabilityVerdict {
  const rule: DecisionRuleKind = input.decisionRule ?? "simple_acceptance";
  const source = recordedResultSource(input.results);
  const asFound = preferredResultSet(
    reportedResultSets(input.method ?? {}),
    ["before", null],
    (set) => set.outputs.conformity_margin !== undefined,
  );
  const marginOutput = asFound?.outputs.conformity_margin;
  const uncertaintyOutput = asFound?.outputs.expanded_uncertainty;
  const margins = marginOutput
    ? decimalValues(reportedValues(marginOutput, source))
    : [];
  const uncertainties = uncertaintyOutput
    ? decimalValues(reportedValues(uncertaintyOutput, source))
    : [];
  const uncertaintyAt = (index: number) =>
    uncertainties.length === margins.length
      ? (uncertainties[index] ?? null)
      : null;
  const decisions = margins.map((margin, index) =>
    decidePoint(rule, margin, uncertaintyAt(index)),
  );
  const pointsTotal = margins.length;
  const pointsWithin = margins.filter(
    (margin) => signOfDecimal(margin) >= 0,
  ).length;

  const conformity: AsFoundConformity =
    pointsTotal === 0
      ? "UNKNOWN"
      : decisions.some(isNonConformingDecision)
        ? "NON_CONFORMING"
        : decisions.some((decision) => decision === "undetermined")
          ? "UNKNOWN"
          : "CONFORMING";

  return {
    conformity,
    pointsTotal,
    pointsWithin,
    margins: margins.map((margin) => Number(canonicalDecimalText(margin))),
    decisionRule: input.decisionRule ?? "undeclared",
    decisions,
  };
}
