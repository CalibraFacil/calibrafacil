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

type AsFoundConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type AsFoundReliabilityVerdict = {
  conformity: AsFoundConformity;
  pointsTotal: number;
  pointsWithin: number;
  margins: number[];
  decisionRule: DecisionRuleKind | "undeclared";
  decisions: PointDecision[];
};

const AS_FOUND_MARGIN_KEY = "margem_conformidade_antes";
const AS_FOUND_UNCERTAINTY_KEY = "incerteza_expandida_antes";

function decimalValues(value: unknown): ExactDecimal[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => decimalValues(item));
  }
  const parsed = readReportValue(value);
  return parsed === null ? [] : [parsed];
}

export function buildAsFoundReliabilityVerdict(input: {
  results: Record<string, unknown> | null | undefined;
  decisionRule?: DecisionRuleKind | null;
}): AsFoundReliabilityVerdict {
  const results = input.results ?? null;
  const rule: DecisionRuleKind = input.decisionRule ?? "simple_acceptance";

  const margins = decimalValues(results?.[AS_FOUND_MARGIN_KEY]);
  const uncertainties = decimalValues(results?.[AS_FOUND_UNCERTAINTY_KEY]);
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
