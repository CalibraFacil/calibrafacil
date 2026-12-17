/**
 * syntax: tokenizeFormula, parseFormula, validateAst and compileFormula on
 * random well-formed formulas (grammar-driven: every operator and function, all
 * depths) and on mutated and invalid text (bad tokens, arity, reserved
 * identifiers, limits exceeded, non-ASCII, very long).
 */

import { parseFormula } from "../../../src/parser/parser.js";
import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ALL_FUNCTIONS, FUNCTIONS, VARIABLE_NAMES, astSize, formulaVariables, numberLiteral, printAst, randomAst, randomPrintStyle, type Ast } from "./formula.js";

const DEFAULT_LIMITS = {
  maxExpressionLength: 2000,
  maxAstDepth: 256,
  maxAstNodes: 512,
  maxIdentifierLength: 96,
  maxNumberLiteralLength: 128,
  maxExponentMagnitude: 12,
};

export function genLimits(rng: Rng): Record<string, unknown> {
  const limits: Record<string, unknown> = { ...DEFAULT_LIMITS };
  if (rng.chance(0.45)) {
    const tweaks: [string, readonly number[]][] = [
      ["maxExpressionLength", [1, 3, 8, 12, 20, 40, 80, 200, 2000, 100000]],
      ["maxAstDepth", [1, 2, 3, 4, 6, 10, 30, 256, 500]],
      ["maxAstNodes", [1, 2, 3, 5, 9, 15, 31, 100, 512, 100000]],
      ["maxIdentifierLength", [1, 2, 3, 5, 8, 96, 1024]],
      ["maxNumberLiteralLength", [1, 2, 3, 5, 8, 20, 128, 10000]],
      ["maxExponentMagnitude", [0, 1, 2, 3, 5, 12, 100, 100000]],
    ];
    const count = rng.int(1, 3);
    for (let index = 0; index < count; index += 1) {
      const [key, values] = rng.pick(tweaks);
      limits[key] = rng.pick(values);
    }
  }
  if (rng.chance(0.12)) limits.maxSignificantDigits = rng.pick([1, 3, 6, 15, 24, 40, 128, 10000]);
  return limits;
}

const FIXED_TEXTS = [
  "", " ", "\n", "()", "(", ")", "((", "))", "(1", "1)", "1 +", "+", "-", "*", "/", "^", "* 2", "1 2", "a b", "1 a", "a 1", "f(1)", "sqrt()", "sqrt(1,2)", "sqrt(,)", "min()", "min(1,)", "max(,1)", "max(1,,2)",
  "if_zero(1,2)", "if_zero(1,2,3,4)", "student_t_inverse_2t(0.05)", "student_t_inverse_2t(0.05, 5, 1)", "abs 1", "abs(1", "abs 1)", "1..2", "1.2.3", "1e", "1e+", "1e-", "1e5e5", "1ee5", ".", ".e1", "5.e1", "x ^ ^ 2", "--x", "-+-x", "+-+x",
  "x^-+-2", "x^--2", "x^2^3", "(x^2)^3", "-x^2", "(-x)^2", "2^-x", "x/-y", "x*-y", "x--y", "1/0", "0^-1", "x^13", "x^-13", "x^12", "x^- + 13", "2^1e400", "x ^ 1e5", "1e13", "1e-13", "1e12", "constructor", "__proto__",
  "toString", "valueOf", "hasOwnProperty", "prototype", "import", "require", "process", "globalThis", "eval(1)", "eval", "Function", "random", "pickRandom", "random()", "x.y", "x[0]", "x ? 1 : 2", "x == 1", "x = 1", "1;2", "'a'", "\"a\"", "`a`",
  "\u00e9", "\u03c0", "x\u00b2", "1,5", "NaN", "Infinity", "undefined", "null", "true", "x!", "x%2", "x|y", "x&y", "~x", "x<y", "x>>1", "\u00d7", "2\u00d73", "\u2212x", "x\u2212y", "\uff11", "\u0661", "1_000", "0x10", "0b1", "1n", "$x", "x$", "@", "#", "\\",
  "\u00a0x", "x\u00a0", "\u2003x", "x\u200b", "\ufeffx", "\u00e9x", "x\u00e9", "_", "__", "_x", "x_", "x1", "1x", "X", "SQRT(4)", "Sqrt(4)", "sqrt (4)", "sqrt\t(4)", "sqrt\n(4)", "min(1, 2, 3, 4, 5, 6, 7, 8)", "max(x)", "min(x, y, z)",
  "if_zero(x, 1, 2)", "student_t_inverse_2t(0.05, 10)", "floor(1.5) + ceil(1.5) + round(1.5) + abs(-2)", "exp(1) + log(2) + log10(3)", "sin(1)+cos(1)+tan(1)+asin(0.5)+acos(0.5)+atan(1)", "0.1+0.2", "1e3*2E-3", "00012.50", "1.e3", ".5e-3",
  "((((((((((x))))))))))", "-(-(-(-x)))", "x-(y-(z-w))", "a/(b/(c/d))", "a^(b^(c^d))", "(a^b)^(c^d)",
];

function badToken(rng: Rng): string {
  return rng.pick(["$", "#", "%", "!", "\"", "'", "`", ";", "=", "<", ">", "[", "]", "{", "}", "&", "|", "~", "?", ":", "\\", "@", "\u00e9", "\u03c0", "\u00d7", "\u2212", "\uff11", "\u00a0", "\u0000", "\u{1f600}", ".."]);
}

function mutate(rng: Rng, text: string): string {
  if (text.length === 0) return rng.pick(FIXED_TEXTS);
  const position = rng.int(0, text.length);
  switch (rng.int(0, 11)) {
    case 0:
      return text.slice(0, position) + badToken(rng) + text.slice(position);
    case 1:
      return text.slice(0, Math.max(0, position - 1)) + text.slice(position);
    case 2:
      return text.slice(0, position) + rng.pick(["+", "-", "*", "/", "^"]) + text.slice(position);
    case 3:
      return text.slice(0, position) + rng.pick(["(", ")"]) + text.slice(position);
    case 4:
      return text.slice(0, position) + "," + text.slice(position);
    case 5:
      return text.replace(/[a-z_][a-z_0-9]*/iu, rng.pick(["constructor", "__proto__", "eval", "process", "random", "foo", "SQRT", "if", "import", "toString"]));
    case 6:
      return text.replace(/\bsqrt|\babs|\bexp|\blog|\bsin|\bcos|\bmin|\bmax/u, rng.pick(["sqr", "Math", "pow", "ln", "sinh", "mean", "fn", "x"]));
    case 7:
      return `${text} ${rng.pick(["x", "1", "(", "y 2", ")", ")", "+"])}`;
    case 8:
      return text.replace(/\d+/u, rng.pick(["1e", "1.2.3", "1e+", "9".repeat(rng.int(130, 200)), "1e99999999", "1e-12345678", "0x1", ".", "1..", "1e1e1"]));
    case 9: {
      const name = rng.pick(ALL_FUNCTIONS);
      const arity = FUNCTIONS[name] as { min: number; max: number | null };
      const count = rng.chance(0.5) ? Math.max(0, arity.min - 1) : (arity.max ?? arity.min) + 1;
      return `${name}(${Array.from({ length: count }, () => "x").join(", ")})`;
    }
    case 10:
      return text + text;
    default:
      return text.slice(0, position) + text.slice(position + rng.int(1, 3));
  }
}

function wellFormed(rng: Rng, depthRange: [number, number], variables = VARIABLE_NAMES.slice(0, 6)): { ast: Ast; text: string } {
  const ast = randomAst(rng, { variables, maxDepth: rng.int(depthRange[0], depthRange[1]), functions: ALL_FUNCTIONS, call: 0.3 });
  return { ast, text: printAst(rng, ast, randomPrintStyle(rng)) };
}

function longText(rng: Rng): string {
  const kind = rng.int(0, 5);
  switch (kind) {
    case 0:
      return Array.from({ length: rng.int(60, 300) }, () => "x").join(" + ");
    case 1:
      return `${"(".repeat(rng.int(250, 270))}x${")".repeat(rng.int(250, 270))}`;
    case 2:
      return `${"-".repeat(rng.int(255, 262))}x`;
    case 3:
      return `x${" ".repeat(rng.pick([1990, 1999, 2000, 2001, 2100]))}`;
    case 4:
      return `${"a".repeat(rng.pick([95, 96, 97, 200]))} + 1`;
    default:
      return `1${"0".repeat(rng.pick([126, 127, 128, 129, 400]))}`;
  }
}

function genText(rng: Rng, depthRange: [number, number]): string {
  const kind = rng.weighted([["wellFormed", 52], ["mutated", 24], ["fixed", 14], ["long", 3], ["literals", 7]] as const);
  switch (kind) {
    case "wellFormed":
      return wellFormed(rng, depthRange).text;
    case "mutated":
      return mutate(rng, rng.chance(0.15) ? rng.pick(FIXED_TEXTS) : wellFormed(rng, [1, 3]).text);
    case "fixed":
      return rng.pick(FIXED_TEXTS);
    case "long":
      return longText(rng);
    default:
      return `${numberLiteral(rng)} ${rng.pick(["+", "*", "-", "/", "^"])} ${numberLiteral(rng)}`;
  }
}

function tryParse(text: string, limits: Record<string, unknown>): Ast | null {
  try {
    return parseFormula(text, limits as unknown as Parameters<typeof parseFormula>[1]) as unknown as Ast;
  } catch {
    return null;
  }
}

export function compileEngineOptions(rng: Rng): Record<string, unknown> | undefined {
  const kind = rng.weighted([["none", 40], ["mode", 20], ["limits", 20], ["precision", 10], ["all", 10]] as const);
  const options: Record<string, unknown> = {};
  if (kind === "none") return undefined;
  if (kind === "mode" || kind === "all") options.numericMode = rng.pick(["decimal", "number"]);
  if (kind === "precision" || kind === "all") options.decimalPrecision = rng.pick([1, 6, 10, 16, 17, 21]);
  if (kind === "limits" || kind === "all") {
    const pairs: [string, readonly number[]][] = [
      ["maxExpressionLength", [10, 50, 200, 2000, 100000]],
      ["maxAstDepth", [2, 5, 20, 256, 500]],
      ["maxAstNodes", [3, 9, 40, 512, 100000]],
      ["maxIdentifierLength", [2, 4, 96, 1024]],
      ["maxNumberLiteralLength", [4, 10, 128, 10000]],
      ["maxExponentMagnitude", [0, 2, 12, 100, 100000]],
      ["maxNumericInputLength", [8, 64, 512, 10000]],
      ["maxSignificantDigits", [3, 24, 128, 10000]],
    ];
    const count = rng.int(1, 4);
    for (let index = 0; index < count; index += 1) {
      const [key, values] = rng.pick(pairs);
      options[key] = rng.pick(values);
    }
  }
  return options;
}

export const syntaxArea: Area = {
  name: "syntax",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill(
      "tokenize",
      context.n(230),
      () => request("internal.tokenizeFormula", [genText(rng, [1, 3]), rng.chance(0.6) ? DEFAULT_LIMITS : genLimits(rng)]),
      { okShare: 0.6, maxBytes: 12000 },
    );
    context.fill(
      "parse",
      context.n(330),
      () => request("internal.parseFormula", [genText(rng, [1, 4]), rng.chance(0.55) ? DEFAULT_LIMITS : genLimits(rng)]),
      { okShare: 0.62, maxBytes: 12000 },
    );
    context.fill(
      "validate",
      context.n(200),
      () => {
        const limits = rng.chance(0.4) ? DEFAULT_LIMITS : genLimits(rng);
        const { ast } = wellFormed(rng, [1, 4], rng.chance(0.3) ? ["constructor", "a", "__proto__", "b"] : undefined);
        let target: unknown = JSON.parse(JSON.stringify(ast));
        const roll = rng.float();
        if (roll < 0.1) target = { kind: rng.pick(["Bogus", "Number", "", "binary"]), name: "x" };
        else if (roll < 0.2) target = injectLiteral(rng, target as Ast);
        const args: unknown[] = [target, limits];
        if (rng.chance(0.4)) {
          const variables = [...formulaVariables(ast)];
          const allowed = rng.chance(0.6) ? variables : variables.slice(0, Math.max(0, variables.length - 1));
          args.push({ allowedVariables: rng.chance(0.5) ? [...allowed, "extra"] : allowed });
        } else if (rng.chance(0.05)) args.push({});
        return request("internal.validateAst", args);
      },
      { okShare: 0.6, maxBytes: 12000 },
    );
    context.fill(
      "compile",
      context.n(250),
      () => {
        const text = rng.chance(0.18) ? rng.pick(FIXED_TEXTS) : genText(rng, [1, 4]);
        const engine = compileEngineOptions(rng);
        const parsed = tryParse(text, { ...DEFAULT_LIMITS, ...(engine ?? {}) });
        const variables = parsed === null ? [] : [...formulaVariables(parsed)];
        const args: unknown[] = [text];
        if (rng.chance(0.3)) {
          const allowed = rng.chance(0.6) ? variables : [...variables.slice(0, Math.max(0, variables.length - 1)), rng.pick(["q", "a", "q_1", "constructor"])];
          args.push({ allowedVariables: allowed });
        } else if (rng.chance(0.03)) args.push({});
        return request("engine.compileFormula", args, engine);
      },
      { okShare: 0.62, maxBytes: 12000 },
    );
  },
};

function injectLiteral(rng: Rng, ast: Ast): Ast {
  const bad = rng.pick(["1e", "abc", "", "1e13", "9".repeat(150), "-5", "0x1", " 1", "1e-13", "1".repeat(129)]);
  const replace = (node: Ast): Ast => {
    if (node.kind === "NumberLiteral") return { kind: "NumberLiteral", raw: bad };
    if (node.kind === "UnaryExpression") return { ...node, argument: replace(node.argument) };
    if (node.kind === "BinaryExpression") return { ...node, left: replace(node.left), right: node.right };
    if (node.kind === "CallExpression") return { ...node, args: node.args.map((arg, index) => (index === 0 ? replace(arg) : arg)) };
    return { kind: "BinaryExpression", operator: "+", left: node, right: { kind: "NumberLiteral", raw: bad } };
  };
  return replace(ast);
}
