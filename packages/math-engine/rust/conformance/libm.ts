/**
 * The `"class"` of a case: the part of its result that goes through the runtime's
 * `Math` in the reference, which differs between runtimes in the last bit.
 *
 * Two classes, both decided on the parsed formula, never on its text:
 *
 * - `"libm"`: the result is a value of such a function. sin, cos, tan, asin, acos,
 *   atan and `Math.pow`. In decimal mode an integer power is exact (big integers)
 *   and only a `^` whose exponent is not an optionally signed integer literal
 *   reaches `Math.pow`; in number mode every `^` does.
 * - `"libm-diff"`: the result takes a difference of such values over a small
 *   step (the numerical derivative, the numerical fallback of a model's
 *   sensitivities, the second-order assessment of a model). The number backend
 *   does this in both modes, so a formula with any `^` is of the class in
 *   decimal mode too. One unit in the last place of the function becomes about
 *   1e-11 of the quotient.
 *
 * `libm-diff` wins over `libm`. A formula that does not parse under any limit was
 * never evaluated and has no class. compileFormula, the parser ops and
 * symbolicDerivative compute nothing with `Math` and are never of a class.
 */

import type { FormulaAstNode } from "../../src/parser/ast.js";
import { parseFormula } from "../../src/parser/parser.js";

export type CaseClass = "libm" | "libm-diff";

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

const SECOND_DIFFERENCE_DIAGNOSTICS: ReadonlySet<string> = new Set(["SENSITIVITY_NUMERICAL_FALLBACK", "LINEARIZATION_SECOND_ORDER_SIGNIFICANT"]);

/** What a formula calls from the runtime's `Math`. */
export interface FormulaTraits {
  /** A call to sin, cos, tan, asin, acos or atan. */
  readonly calls: boolean;
  /** Any `^`. */
  readonly power: boolean;
  /** A `^` whose exponent is not an optionally signed integer literal. */
  readonly nonIntegerPower: boolean;
}

function isIntegerLiteral(node: FormulaAstNode): boolean {
  if (node.kind === "NumberLiteral") return Number.isInteger(Number(node.raw));
  if (node.kind === "UnaryExpression") return isIntegerLiteral(node.argument);
  return false;
}

interface Found {
  calls: boolean;
  power: boolean;
  nonIntegerPower: boolean;
}

function collect(node: FormulaAstNode, found: Found): void {
  switch (node.kind) {
    case "NumberLiteral":
    case "Variable":
      return;
    case "UnaryExpression":
      collect(node.argument, found);
      return;
    case "BinaryExpression":
      if (node.operator === "^") {
        found.power = true;
        if (!isIntegerLiteral(node.right)) found.nonIntegerPower = true;
      }
      collect(node.left, found);
      collect(node.right, found);
      return;
    case "CallExpression":
      if (LIBM_FUNCTIONS.has(node.functionName)) found.calls = true;
      for (const arg of node.args) collect(arg, found);
      return;
  }
}

export function astTraits(node: FormulaAstNode): FormulaTraits {
  const found: Found = { calls: false, power: false, nonIntegerPower: false };
  collect(node, found);
  return found;
}

export function formulaTraits(formula: unknown): FormulaTraits | undefined {
  if (typeof formula !== "string") return undefined;
  let ast: FormulaAstNode;
  try {
    ast = parseFormula(formula, PERMISSIVE_LIMITS);
  } catch {
    return undefined;
  }
  return astTraits(ast);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function looksLikeAst(value: unknown): value is FormulaAstNode {
  return isRecord(value) && typeof value.kind === "string";
}

function safeAstTraits(ast: FormulaAstNode): FormulaTraits | undefined {
  try {
    return astTraits(ast);
  } catch {
    return undefined;
  }
}

/** The numeric mode of the engine a request builds: decimal unless its options say `number`. */
export function numericModeOf(engine: unknown): "decimal" | "number" {
  return isRecord(engine) && engine.numericMode === "number" ? "number" : "decimal";
}

/** Whether evaluating a formula in a numeric mode takes a value from the runtime's `Math`. */
export function evaluationUsesLibm(traits: FormulaTraits, mode: "decimal" | "number"): boolean {
  return traits.calls || (mode === "number" ? traits.power : traits.nonIntegerPower);
}

/** Whether a formula takes a difference of values of `Math`: any power counts, as the number backend does the difference in both modes. */
export function differenceUsesLibm(traits: FormulaTraits): boolean {
  return traits.calls || traits.power;
}

function responseDiagnosticCodes(expect: unknown): ReadonlySet<string> {
  const codes = new Set<string>();
  if (!isRecord(expect) || expect.ok !== true || !isRecord(expect.value)) return codes;
  const diagnostics = expect.value.diagnostics;
  if (!Array.isArray(diagnostics)) return codes;
  for (const diagnostic of diagnostics) if (isRecord(diagnostic) && typeof diagnostic.code === "string") codes.add(diagnostic.code);
  return codes;
}

export interface ClassifiableRequest {
  readonly op: string;
  readonly engine?: unknown;
  readonly args: readonly unknown[];
}

/** The class of a case: its request as written on the wire and the reference's own response. */
export function classOfCase(request: ClassifiableRequest, expect: unknown): CaseClass | undefined {
  const mode = numericModeOf(request.engine);
  switch (request.op) {
    case "engine.evaluateFormula": {
      const traits = formulaTraits(request.args[0]);
      return traits !== undefined && evaluationUsesLibm(traits, mode) ? "libm" : undefined;
    }
    case "engine.evaluateMeasurementModel": {
      const input = request.args[0];
      const traits = isRecord(input) ? formulaTraits(input.formula) : undefined;
      if (traits === undefined) return undefined;
      if (differenceUsesLibm(traits)) {
        for (const code of responseDiagnosticCodes(expect)) if (SECOND_DIFFERENCE_DIAGNOSTICS.has(code)) return "libm-diff";
      }
      return evaluationUsesLibm(traits, mode) ? "libm" : undefined;
    }
    case "internal.numericalDerivative": {
      const ast = request.args[0];
      const traits = looksLikeAst(ast) ? safeAstTraits(ast) : undefined;
      return traits !== undefined && differenceUsesLibm(traits) ? "libm-diff" : undefined;
    }
    default:
      return undefined;
  }
}
