import type { SyntaxNode } from "@calibra-facil/math-engine/client";

import { warningDiagnostic } from "./diagnostics";
import type { MethodDiagnostic } from "./types";

const ROUNDED_FUNCTIONS: ReadonlySet<string> = new Set([
  "sqrt",
  "exp",
  "log",
  "log10",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "pi",
  "student_t_inverse_2t",
]);

const TRUNCATING_ARGUMENTS: ReadonlyMap<string, number> = new Map([
  ["student_t_inverse_2t", 1],
  ["floor", 0],
  ["ceil", 0],
  ["round", 0],
]);

export type FormulaTree = {
  readonly key: string;
  readonly tree: SyntaxNode;
  readonly roundedNames: ReadonlySet<string>;
};

function isIntegerLiteral(node: SyntaxNode): boolean {
  if (node.kind === "negate") return isIntegerLiteral(node.operand);
  return node.kind === "literal" && /^-?\d+$/.test(node.value);
}

function dependsOnRounding(
  node: SyntaxNode,
  rounded: ReadonlySet<string>,
  local: ReadonlySet<string>,
): boolean {
  switch (node.kind) {
    case "literal":
      return false;
    case "variable":
      return rounded.has(node.name) || local.has(node.name);
    case "negate":
      return dependsOnRounding(node.operand, rounded, local);
    case "binary":
      if (node.operator === "^" && !isIntegerLiteral(node.right)) return true;
      return (
        dependsOnRounding(node.left, rounded, local) ||
        dependsOnRounding(node.right, rounded, local)
      );
    case "call":
      return (
        ROUNDED_FUNCTIONS.has(node.function) ||
        node.arguments.some((argument) =>
          dependsOnRounding(argument, rounded, local),
        )
      );
  }
}

function truncatingCalls(
  node: SyntaxNode,
): { function: string; argument: SyntaxNode }[] {
  switch (node.kind) {
    case "literal":
    case "variable":
      return [];
    case "negate":
      return truncatingCalls(node.operand);
    case "binary":
      return [...truncatingCalls(node.left), ...truncatingCalls(node.right)];
    case "call": {
      const position = TRUNCATING_ARGUMENTS.get(node.function);
      const argument =
        position === undefined ? undefined : node.arguments[position];
      return [
        ...(argument === undefined
          ? []
          : [{ function: node.function, argument }]),
        ...node.arguments.flatMap(truncatingCalls),
      ];
    }
  }
}

function roundedFormulaKeys(
  formulas: readonly FormulaTree[],
): ReadonlySet<string> {
  const rounded = new Set<string>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const formula of formulas) {
      if (rounded.has(formula.key)) continue;
      if (dependsOnRounding(formula.tree, rounded, formula.roundedNames)) {
        rounded.add(formula.key);
        changed = true;
      }
    }
  }
  return rounded;
}

export function degreesOfFreedomDiagnostics(
  formulas: readonly FormulaTree[],
): MethodDiagnostic[] {
  const rounded = roundedFormulaKeys(formulas);
  return formulas.flatMap((formula) =>
    truncatingCalls(formula.tree)
      .filter((call) =>
        dependsOnRounding(call.argument, rounded, formula.roundedNames),
      )
      .map((call) =>
        warningDiagnostic(
          "FORMULA_TRUNCATED_ARGUMENT_ROUNDED",
          `Formula ${formula.key} truncates to an integer (${call.function}) a value computed through a rounded function; an exact integer may arrive as one less. Write it from squares and products of the inputs.`,
          `formulas.${formula.key}`,
          { function: call.function },
        ),
      ),
  );
}
