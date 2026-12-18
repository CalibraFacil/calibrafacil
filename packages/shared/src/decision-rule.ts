import {
  DECIMAL_ZERO,
  absoluteDecimal,
  compareDecimals,
  negateDecimal,
  toExactDecimal,
  type ExactDecimal,
} from "./decimal";
import { isRecord } from "./record";
import { uiText, uiTextRecord } from "./ui-text.js";
export const DECISION_RULE_KINDS = [
  "simple_acceptance",
  "guarded_acceptance",
  "non_binary",
] as const;

export type DecisionRuleKind = (typeof DECISION_RULE_KINDS)[number];

export type PointDecision =
  | "pass"
  | "conditional_pass"
  | "conditional_fail"
  | "fail"
  | "undetermined";

export const DECISION_RULE_LABELS: Record<DecisionRuleKind, string> =
  uiTextRecord({
    simple_acceptance: uiText(
      "Aceitação simples (ILAC-G8, sem banda de guarda)",
    ),
    guarded_acceptance: uiText(
      "Aceitação com banda de guarda w = U (ILAC-G8, binária)",
    ),
    non_binary: uiText(
      "Regra não binária com w = U (ILAC-G8: conforme, conforme condicional, não conforme condicional, não conforme)",
    ),
  });

export function isDecisionRuleKind(value: unknown): value is DecisionRuleKind {
  return (
    typeof value === "string" &&
    DECISION_RULE_KINDS.some((kind) => kind === value)
  );
}

export function decidePoint(
  kind: DecisionRuleKind,
  margin: unknown,
  expandedUncertainty: unknown,
): PointDecision {
  const exactMargin = toExactDecimal(margin);
  if (exactMargin === null) return "undetermined";
  const atLeast = (bound: ExactDecimal) =>
    compareDecimals(exactMargin, bound) >= 0;
  if (kind === "simple_acceptance") {
    return atLeast(DECIMAL_ZERO) ? "pass" : "fail";
  }
  const uncertainty = toExactDecimal(expandedUncertainty);
  if (uncertainty === null) return "undetermined";
  const guard = absoluteDecimal(uncertainty);
  if (kind === "guarded_acceptance") return atLeast(guard) ? "pass" : "fail";
  if (atLeast(guard)) return "pass";
  if (atLeast(DECIMAL_ZERO)) return "conditional_pass";
  if (atLeast(negateDecimal(guard))) return "conditional_fail";
  return "fail";
}

export function isNonConformingDecision(decision: PointDecision): boolean {
  return decision === "fail" || decision === "conditional_fail";
}

export type PointsConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type PointsDecision = {
  conformity: PointsConformity;
  decisions: PointDecision[];
  pointsTotal: number;
  pointsWithin: number;
};

function isWithin(decision: PointDecision): boolean {
  return decision === "pass" || decision === "conditional_pass";
}

export function decidePoints(
  kind: DecisionRuleKind,
  margins: ReadonlyArray<unknown>,
  expandedUncertainties: ReadonlyArray<unknown>,
): PointsDecision {
  const uncertaintyAt = (index: number) =>
    expandedUncertainties.length === margins.length
      ? (expandedUncertainties[index] ?? null)
      : null;
  const decisions = margins.map((margin, index) =>
    decidePoint(kind, margin, uncertaintyAt(index)),
  );
  const pointsTotal = decisions.length;
  const conformity: PointsConformity =
    pointsTotal === 0
      ? "UNKNOWN"
      : decisions.some(isNonConformingDecision)
        ? "NON_CONFORMING"
        : decisions.some((decision) => decision === "undetermined")
          ? "UNKNOWN"
          : "CONFORMING";
  return {
    conformity,
    decisions,
    pointsTotal,
    pointsWithin: decisions.filter(isWithin).length,
  };
}

export function decisionRuleKindOf(
  methodSnapshot: unknown,
): DecisionRuleKind | null {
  if (!isRecord(methodSnapshot)) return null;
  const content = methodSnapshot.certificateContent;
  if (!isRecord(content)) return null;
  return isDecisionRuleKind(content.decisionRuleKind)
    ? content.decisionRuleKind
    : null;
}
