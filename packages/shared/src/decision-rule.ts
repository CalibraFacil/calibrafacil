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
      "Aceitação simples (ILAC-G8 4.2.1, sem banda de guarda)",
    ),
    guarded_acceptance: uiText(
      "Aceitação com banda de guarda w = U (ILAC-G8 4.2.2, binária)",
    ),
    non_binary: uiText(
      "Regra não binária com w = U (ILAC-G8 4.2.3: conforme, conforme condicional, não conforme condicional, não conforme)",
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
  margin: number,
  expandedUncertainty: number | null,
): PointDecision {
  if (kind === "simple_acceptance") return margin >= 0 ? "pass" : "fail";
  if (expandedUncertainty === null || !Number.isFinite(expandedUncertainty)) {
    return "undetermined";
  }
  const guard = Math.abs(expandedUncertainty);
  if (kind === "guarded_acceptance") return margin >= guard ? "pass" : "fail";
  if (margin >= guard) return "pass";
  if (margin >= 0) return "conditional_pass";
  if (margin >= -guard) return "conditional_fail";
  return "fail";
}

export function isNonConformingDecision(decision: PointDecision): boolean {
  return decision === "fail" || decision === "conditional_fail";
}
