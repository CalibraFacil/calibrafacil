/**
 * A grammar-driven generator of formulas: a random syntax tree, and its text with
 * the parentheses the grammar needs plus parentheses and white space it does not.
 */

import type { Rng } from "../rng.js";
import { digits, randomDecimalText } from "./common.js";

export type Ast =
  | { kind: "NumberLiteral"; raw: string }
  | { kind: "Variable"; name: string }
  | { kind: "UnaryExpression"; operator: "+" | "-"; argument: Ast }
  | { kind: "BinaryExpression"; operator: "+" | "-" | "*" | "/" | "^"; left: Ast; right: Ast }
  | { kind: "CallExpression"; functionName: string; args: Ast[] };

export const FUNCTIONS: Readonly<Record<string, { min: number; max: number | null }>> = {
  sqrt: { min: 1, max: 1 },
  abs: { min: 1, max: 1 },
  sin: { min: 1, max: 1 },
  cos: { min: 1, max: 1 },
  tan: { min: 1, max: 1 },
  asin: { min: 1, max: 1 },
  acos: { min: 1, max: 1 },
  atan: { min: 1, max: 1 },
  log: { min: 1, max: 1 },
  log10: { min: 1, max: 1 },
  exp: { min: 1, max: 1 },
  min: { min: 1, max: null },
  max: { min: 1, max: null },
  floor: { min: 1, max: 1 },
  ceil: { min: 1, max: 1 },
  round: { min: 1, max: 1 },
  student_t_inverse_2t: { min: 2, max: 2 },
  if_zero: { min: 3, max: 3 },
};

export const SMOOTH_FUNCTIONS = ["sqrt", "sin", "cos", "tan", "asin", "acos", "atan", "log", "log10", "exp"] as const;
export const ALL_FUNCTIONS = Object.keys(FUNCTIONS);

export interface FormulaConfig {
  readonly variables: readonly string[];
  readonly maxDepth: number;
  readonly functions: readonly string[];
  readonly operators?: readonly ("+" | "-" | "*" | "/" | "^")[];
  /** Probability that a leaf is a variable rather than a number. */
  readonly variableShare?: number;
  readonly unary?: number;
  readonly call?: number;
  readonly integerPowers?: boolean;
}

const SMALL_EXPONENTS = ["2", "3", "0.5", "4", "-1", "-2", "1.5", "5", "2.5", "10", "12", "-3", "0", "1", "6", "1e1", "2.0", "0.25", "-0.5", "7", "1.1", "11", "8"];

export function numberLiteral(rng: Rng, style?: string): string {
  const kind =
    style ??
    rng.weighted([
      ["int", 30],
      ["decimal", 30],
      ["small", 12],
      ["exponent", 8],
      ["dotLeading", 4],
      ["dotTrailing", 3],
      ["long", 4],
      ["zeroPadded", 3],
      ["tiny", 3],
      ["big", 3],
    ] as const);
  switch (kind) {
    case "int":
      return String(rng.pick([0, 1, 2, 3, 4, 5, 10, 100]) + (rng.chance(0.5) ? 0 : rng.int(0, 999)));
    case "decimal":
      return randomDecimalText(rng, { integerDigits: rng.int(1, 4), fractionDigits: rng.int(1, 6), exponent: false, signs: false });
    case "small":
      return rng.pick(["0.5", "0.25", "0.1", "0.01", "1.5", "2.5", "0.001", "3.14159", "9.81", "273.15", "1e-3", "6.022e23"]);
    case "exponent":
      return `${randomDecimalText(rng, { integerDigits: 1, fractionDigits: rng.int(0, 3), exponent: false, signs: false })}${rng.pick(["e", "E"])}${rng.pick(["", "+", "-"])}${rng.int(0, 12)}`;
    case "dotLeading":
      return `.${digits(rng, rng.int(1, 5), false)}`;
    case "dotTrailing":
      return `${rng.int(0, 99)}.`;
    case "long":
      return `${digits(rng, rng.int(1, 10))}.${digits(rng, rng.int(15, 40), false)}`;
    case "zeroPadded":
      return `${"0".repeat(rng.int(1, 5))}${rng.int(1, 99)}${rng.pick(["", ".50", ".000"])}`;
    case "tiny":
      return `0.${"0".repeat(rng.int(3, 15))}${rng.int(1, 999)}`;
    default:
      return `${rng.int(1, 9)}${"0".repeat(rng.int(6, 14))}`;
  }
}

function leaf(rng: Rng, config: FormulaConfig): Ast {
  if (config.variables.length > 0 && rng.chance(config.variableShare ?? 0.6)) return { kind: "Variable", name: rng.pick(config.variables) };
  return { kind: "NumberLiteral", raw: numberLiteral(rng) };
}

export function randomAst(rng: Rng, config: FormulaConfig, depth = 0): Ast {
  if (depth >= config.maxDepth || rng.chance(0.14 + depth * 0.05)) return leaf(rng, config);
  const roll = rng.float();
  const unaryShare = config.unary ?? 0.08;
  const callShare = config.functions.length === 0 ? 0 : (config.call ?? 0.25);
  if (roll < unaryShare) return { kind: "UnaryExpression", operator: rng.pick(["-", "-", "+"] as const), argument: randomAst(rng, config, depth + 1) };
  if (roll < unaryShare + callShare) {
    const functionName = rng.pick(config.functions);
    const arity = FUNCTIONS[functionName] as { min: number; max: number | null };
    const count = arity.max === null ? rng.int(arity.min, arity.min + 3) : arity.min;
    return { kind: "CallExpression", functionName, args: Array.from({ length: count }, () => randomAst(rng, config, depth + 1)) };
  }
  const operator = rng.weighted(
    (config.operators ?? ["+", "-", "*", "/", "^"]).map((op) => [op, op === "+" ? 25 : op === "-" ? 20 : op === "*" ? 25 : op === "/" ? 15 : 12] as const),
  );
  if (operator === "^") {
    const exponent: Ast = rng.chance(config.integerPowers === true ? 0.97 : 0.8)
      ? { kind: "NumberLiteral", raw: config.integerPowers === true ? rng.pick(["2", "3", "4", "-1", "-2", "0", "1", "5", "10"]) : rng.pick(SMALL_EXPONENTS) }
      : randomAst(rng, config, depth + 2);
    const negative = exponent.kind === "NumberLiteral" && exponent.raw.startsWith("-");
    const right: Ast = negative ? { kind: "UnaryExpression", operator: "-", argument: { kind: "NumberLiteral", raw: (exponent as { raw: string }).raw.slice(1) } } : exponent;
    return { kind: "BinaryExpression", operator, left: randomAst(rng, config, depth + 1), right };
  }
  return { kind: "BinaryExpression", operator, left: randomAst(rng, config, depth + 1), right: randomAst(rng, config, depth + 1) };
}

function precedence(node: Ast): number {
  switch (node.kind) {
    case "BinaryExpression":
      return node.operator === "+" || node.operator === "-" ? 1 : node.operator === "*" || node.operator === "/" ? 2 : 4;
    case "UnaryExpression":
      return 3;
    default:
      return 5;
  }
}

export interface PrintStyle {
  readonly extraParentheses: number;
  readonly spacing: "none" | "single" | "mixed";
}

export function randomPrintStyle(rng: Rng): PrintStyle {
  return {
    extraParentheses: rng.pick([0, 0, 0, 0.05, 0.15, 0.4]),
    spacing: rng.weighted([["none", 3], ["single", 5], ["mixed", 2]] as const),
  };
}

export function printAst(rng: Rng, node: Ast, style: PrintStyle = { extraParentheses: 0, spacing: "single" }): string {
  const gap = (): string => {
    if (style.spacing === "none") return "";
    if (style.spacing === "single") return " ";
    return rng.pick(["", " ", "  ", "\t", " \n ", "\r\n"]);
  };
  const wrap = (text: string, extra: boolean): string => (extra && rng.chance(style.extraParentheses) ? `(${gap()}${text}${gap()})` : text);
  const print = (current: Ast, minimum: number): string => {
    let text: string;
    switch (current.kind) {
      case "NumberLiteral":
        text = current.raw;
        break;
      case "Variable":
        text = current.name;
        break;
      case "UnaryExpression":
        text = `${current.operator}${gap()}${print(current.argument, 3)}`;
        break;
      case "BinaryExpression": {
        const own = precedence(current);
        const left = print(current.left, current.operator === "^" ? 5 : own);
        const right = print(current.right, current.operator === "^" ? 3 : own + 1);
        text = `${left}${gap()}${current.operator}${gap()}${right}`;
        break;
      }
      default:
        text = `${current.functionName}${gap() === "" || rng.chance(0.9) ? "" : " "}(${gap()}${current.args.map((arg) => print(arg, 1)).join(`${gap()},${gap()}`)}${gap()})`;
    }
    const needed = precedence(current) < minimum;
    return needed ? `(${gap()}${text}${gap()})` : wrap(text, true);
  };
  return print(node, 1);
}

export function formulaVariables(node: Ast, into = new Set<string>()): Set<string> {
  switch (node.kind) {
    case "Variable":
      into.add(node.name);
      break;
    case "UnaryExpression":
      formulaVariables(node.argument, into);
      break;
    case "BinaryExpression":
      formulaVariables(node.left, into);
      formulaVariables(node.right, into);
      break;
    case "CallExpression":
      for (const arg of node.args) formulaVariables(arg, into);
      break;
    default:
  }
  return into;
}

export function astSize(node: Ast): number {
  switch (node.kind) {
    case "UnaryExpression":
      return 1 + astSize(node.argument);
    case "BinaryExpression":
      return 1 + astSize(node.left) + astSize(node.right);
    case "CallExpression":
      return 1 + node.args.reduce((sum, arg) => sum + astSize(arg), 0);
    default:
      return 1;
  }
}

export const VARIABLE_NAMES = ["a", "b", "c", "x", "y", "z", "t", "u", "v", "w", "m", "L", "T_ref", "rho_a", "k1", "_q"];
