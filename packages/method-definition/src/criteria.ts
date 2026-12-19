import { compareDecimalText } from "@calibra-facil/shared/decimal";
import type { CriterionOperator } from "./types";

const COMPARATORS = ["<=", ">=", "==", "!=", "<", ">"] as const;
const LINE_TERMINATOR = /[\n\r\u2028\u2029]/;

export type CriterionComparison = {
  left: string;
  operator: CriterionOperator;
  right: string;
};

export function splitComparison(
  expression: string,
): CriterionComparison | null {
  for (let index = 1; index < expression.length; index += 1) {
    const operator = COMPARATORS.find((candidate) =>
      expression.startsWith(candidate, index),
    );
    if (!operator) continue;
    const left = expression.slice(0, index).trim();
    if (!left) continue;
    const right = expression.slice(index + operator.length).trim();
    if (!right || LINE_TERMINATOR.test(left) || LINE_TERMINATOR.test(right)) {
      return null;
    }
    return { left, operator, right };
  }
  return null;
}

export function criterionHolds(
  left: string,
  operator: CriterionOperator,
  right: string,
): boolean {
  const comparison = compareDecimalText(left, right);
  switch (operator) {
    case "<":
      return comparison < 0;
    case "<=":
      return comparison <= 0;
    case ">":
      return comparison > 0;
    case ">=":
      return comparison >= 0;
    case "==":
      return comparison === 0;
    case "!=":
      return comparison !== 0;
  }
}
