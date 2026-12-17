/**
 * The `"class": "libm"` of a case: its formula goes through the runtime's `Math`
 * in the reference, which differs between runtimes in the last bit.
 *
 * Decided on the parsed formula, never on its text: a call to sin, cos, tan,
 * asin, acos or atan, or a `^` whose exponent is not an integer literal
 * (optionally signed). A formula that does not parse under any limit was never
 * evaluated, and a case that only compiles, parses or differentiates symbolically
 * computes nothing with `Math`: compileFormula, tokenizeFormula, parseFormula,
 * validateAst and symbolicDerivative are never of the class. The classified ops
 * are engine.evaluateFormula, engine.evaluateMeasurementModel and
 * numericalDerivative (which evaluates the formula).
 */

import type { FormulaAstNode } from "../../src/parser/ast.js";
import { parseFormula } from "../../src/parser/parser.js";

const LIBM_FUNCTIONS: ReadonlySet<string> = new Set(["sin", "cos", "tan", "asin", "acos", "atan"]);

const PERMISSIVE_LIMITS = {
  maxExpressionLength: 100000,
  maxAstDepth: 500,
  maxAstNodes: 100000,
  maxIdentifierLength: 1024,
  maxNumberLiteralLength: 10000,
  maxExponentMagnitude: 100000,
  maxSignificantDigits: 10000,
};

function isIntegerLiteral(node: FormulaAstNode): boolean {
  if (node.kind === "NumberLiteral") return Number.isInteger(Number(node.raw));
  if (node.kind === "UnaryExpression") return isIntegerLiteral(node.argument);
  return false;
}

export function astUsesLibm(node: FormulaAstNode): boolean {
  switch (node.kind) {
    case "NumberLiteral":
    case "Variable":
      return false;
    case "UnaryExpression":
      return astUsesLibm(node.argument);
    case "BinaryExpression":
      if (node.operator === "^" && !isIntegerLiteral(node.right)) return true;
      return astUsesLibm(node.left) || astUsesLibm(node.right);
    case "CallExpression":
      return LIBM_FUNCTIONS.has(node.functionName) || node.args.some((arg) => astUsesLibm(arg));
  }
}

export function formulaTextUsesLibm(formula: unknown): boolean {
  if (typeof formula !== "string") return false;
  let ast: FormulaAstNode;
  try {
    ast = parseFormula(formula, PERMISSIVE_LIMITS);
  } catch {
    return false;
  }
  return astUsesLibm(ast);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function looksLikeAst(value: unknown): value is FormulaAstNode {
  return isRecord(value) && typeof value.kind === "string";
}

/** The wire form of a request: `args` as written in a case. */
export function requestUsesLibm(op: string, args: readonly unknown[]): boolean {
  switch (op) {
    case "engine.evaluateFormula":
      return formulaTextUsesLibm(args[0]);
    case "engine.evaluateMeasurementModel": {
      const input = args[0];
      return isRecord(input) && formulaTextUsesLibm(input.formula);
    }
    case "internal.numericalDerivative": {
      const ast = args[0];
      return looksLikeAst(ast) && safeAstUsesLibm(ast);
    }
    default:
      return false;
  }
}

function safeAstUsesLibm(ast: FormulaAstNode): boolean {
  try {
    return astUsesLibm(ast);
  } catch {
    return false;
  }
}
