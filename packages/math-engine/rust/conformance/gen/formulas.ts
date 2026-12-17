/**
 * formulas: engine.evaluateFormula on random formulas with random inputs
 * (numbers and decimal strings), in decimal and in number mode and under the
 * method options of the product, with domain errors, division by zero,
 * missing and unused inputs and exponent limits.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ALL_FUNCTIONS, VARIABLE_NAMES, formulaVariables, printAst, randomAst, randomPrintStyle, type Ast, type FormulaConfig } from "./formula.js";
import { NAN, INF, NEG_ZERO, UNDEF, wireNumber } from "./common.js";

const PROTO_KEY: unknown = JSON.parse('{"__proto__":1}');

export const METHOD_OPTIONS = { numericMode: "decimal", rejectUnusedInputs: true, maxExponentMagnitude: 12, maxSignificantDigits: 24 };

const INPUT_NUMBERS = [0, 1, -1, 2, 3, 0.5, -0.5, 0.1, 0.2, 2.5, -2.5, 3.14159, 10, 100, 1000, 1e-5, -1e-5, 1e6, 12.5, 7, 9.81, 273.15, 1234.5678, 0.001, 45, 90, 180, -7, 1e-10, 25, 0.25];
const INPUT_TEXTS = [
  "0", "1", "-1", "0.1", "0.2", "2.5", "-2.50", "3.14159265358979323846", "12.3456789012345678901234", "1e-3", "1E3", "6.02214076e23", "1.5e-12", "007", ".5", "5.", "+3", "-0", "0.000000001", "123456789012345678901234567890",
  "99999999999999999999.99999999999999999999", "0.30000000000000004", "1e12", "1e-12", "10", "100.00", "0.5", "0.75", "-0.75", "1.0000000000000001", "4", "9", "16", "2", "3", "5.5", "-3.25",
];

export function randomInput(rng: Rng, safe = false): unknown {
  const kind = rng.weighted([["number", 45], ["text", 45], ["generated", 10]] as const);
  if (kind === "number") return wireNumber(rng.pick(INPUT_NUMBERS));
  if (kind === "text") return rng.pick(INPUT_TEXTS);
  const digitsCount = rng.int(1, safe ? 12 : 30);
  const integer = rng.int(0, 10 ** Math.min(9, digitsCount)).toString();
  const fraction = Array.from({ length: rng.int(0, digitsCount) }, () => rng.int(0, 9)).join("");
  return `${rng.chance(0.3) ? "-" : ""}${integer}${fraction === "" ? "" : `.${fraction}`}`;
}

export function randomInputs(rng: Rng, variables: readonly string[], options: { safe?: boolean } = {}): Record<string, unknown> {
  const inputs: Record<string, unknown> = {};
  for (const name of variables) inputs[name] = randomInput(rng, options.safe);
  return inputs;
}

export function engineOptionVariant(rng: Rng, base: "decimal" | "number" | "default"): Record<string, unknown> | undefined {
  const options: Record<string, unknown> = base === "default" ? {} : { numericMode: base };
  const roll = rng.float();
  if (roll < 0.55) return base === "default" ? undefined : options;
  if (roll < 0.7) options.decimalPrecision = rng.pick([1, 2, 3, 6, 10, 15, 16, 17, 20, 21]);
  else if (roll < 0.8) options.maxExponentMagnitude = rng.pick([0, 1, 2, 3, 5, 12, 20, 50, 400]);
  else if (roll < 0.88) options.maxSignificantDigits = rng.pick([1, 3, 6, 15, 17, 24, 40, 128]);
  else if (roll < 0.94) options.maxNumericInputLength = rng.pick([3, 5, 8, 16, 64]);
  else {
    options.decimalPrecision = rng.pick([6, 12, 21]);
    options.maxExponentMagnitude = rng.pick([6, 12, 30]);
    options.maxSignificantDigits = rng.pick([12, 24, 60]);
  }
  return options;
}

function formulaConfig(rng: Rng, safe: boolean): FormulaConfig {
  const variables = VARIABLE_NAMES.slice(0, rng.int(1, 4));
  return {
    variables,
    maxDepth: rng.int(1, 3),
    functions: safe ? ["sqrt", "abs", "exp", "min", "max", "floor", "ceil", "round", "if_zero", "log"] : ALL_FUNCTIONS,
    call: safe ? 0.22 : 0.3,
    variableShare: 0.65,
    integerPowers: rng.chance(0.45),
  };
}

function randomEvaluation(rng: Rng, engine: Record<string, unknown> | undefined) {
  const safe = rng.chance(0.35);
  const config = formulaConfig(rng, safe);
  const ast: Ast = randomAst(rng, config);
  const text = printAst(rng, ast, randomPrintStyle(rng));
  const variables = [...formulaVariables(ast)];
  const inputs = randomInputs(rng, variables, { safe });
  if (rng.chance(0.03) && variables.length > 0) delete inputs[rng.pick(variables)];
  if (rng.chance(0.05)) inputs[rng.pick(["unused", "extra_1", "q"])] = randomInput(rng);
  const args: unknown[] = [text, inputs];
  if (rng.chance(0.08)) args.push({ rejectUnusedInputs: rng.chance(0.5) });
  return request("engine.evaluateFormula", args, engine);
}

interface Template {
  readonly formula: string;
  readonly inputs: (rng: Rng) => Record<string, unknown>;
}

const ZERO_LIKE = ["0", "0.0", "-0", "0e5", "0.000", "00"];

const TEMPLATES: readonly Template[] = [
  { formula: "x / y", inputs: (rng) => ({ x: randomInput(rng), y: rng.pick(ZERO_LIKE) }) },
  { formula: "1 / (a - b)", inputs: (rng) => { const v = rng.pick(["1.5", "2", "0.1"]); return { a: v, b: v }; } },
  { formula: "log(x)", inputs: (rng) => ({ x: rng.pick(["0", "-1", "-0.5", "1e-5", "0", "2", "1e300"]) }) },
  { formula: "log10(x)", inputs: (rng) => ({ x: rng.pick(["0", "-1", "100", "0.001", "1e-300"]) }) },
  { formula: "sqrt(x)", inputs: (rng) => ({ x: rng.pick(["-1", "-0.0001", "0", "2", "1e-30", "-1e-300"]) }) },
  { formula: "asin(x)", inputs: (rng) => ({ x: rng.pick(["2", "-1.0001", "1", "-1", "0.5", "1.0000000000000002"]) }) },
  { formula: "acos(x)", inputs: (rng) => ({ x: rng.pick(["2", "-1.0001", "1", "-1", "0.5"]) }) },
  { formula: "x ^ y", inputs: (rng) => ({ x: rng.pick(["-8", "-2", "0", "2", "-1"]), y: rng.pick(["0.5", "-0.5", "1.5", "0.3333333333333333", "-1", "-2", "0", "3", "20", "13", "12", "-13", "1e5"]) }) },
  { formula: "0 ^ y", inputs: (rng) => ({ y: rng.pick(["-1", "-2", "0", "1", "-0.5", "2"]) }) },
  { formula: "exp(x)", inputs: (rng) => ({ x: rng.pick(["1000", "710", "709", "-1000", "-745", "-746", "0", "1", "50", "-50", "700.5"]) }) },
  { formula: "10 ^ x", inputs: (rng) => ({ x: rng.pick(["12", "13", "-12", "-13", "6", "0.5", "2.5"]) }) },
  { formula: "x ^ 13", inputs: () => ({ x: "2" }) },
  { formula: "x ^ -13", inputs: () => ({ x: "2" }) },
  { formula: "x * x", inputs: (rng) => ({ x: rng.pick(["1e200", "1e155", "1e-200", "1e308", "123456789012345678901234567890"]) }) },
  { formula: "x * y * z", inputs: (rng) => ({ x: rng.pick(["1e150", "1e100"]), y: rng.pick(["1e150", "1e200", "1e-300"]), z: rng.pick(["1e150", "1e100", "0"]) }) },
  { formula: "x + y", inputs: (rng) => (rng.chance(0.5) ? { x: randomInput(rng) } : { y: randomInput(rng), x: rng.pick(["abc", "", " 1", "1 ", "1e", "NaN", "Infinity", "-Infinity", "0x1", "1,5", "--1", "1e999"]) }) },
  { formula: "x + y", inputs: (rng) => ({ x: rng.pick([NAN, INF, NEG_ZERO, UNDEF, null, true, "1", [1], {}]), y: 1 }) },
  { formula: "student_t_inverse_2t(a, d)", inputs: (rng) => ({ a: rng.pick(["0.05", "0.01", "0.3173", "0", "1", "1.5", "-0.1", "1e-10", "0.9999", "0.5"]), d: rng.pick(["1", "2", "5", "10", "30", "0", "-1", "2.9", "0.5", "1e6", "100000", "100001", "1e9"]) }) },
  { formula: "tan(x)", inputs: (rng) => ({ x: rng.pick(["1.5707963267948966", "0", "1", "3.141592653589793", "1e10", "-1e10", "1e22"]) }) },
  { formula: "round(x) + floor(x) + ceil(x)", inputs: (rng) => ({ x: rng.pick(["-2.5", "-1.5", "-0.5", "0.5", "1.5", "2.5", "2.4999999999999999", "0.49999999999999994", "-0.4", "1e20", "-1e-20"]) }) },
  { formula: "min(a, b, c)", inputs: (rng) => ({ a: randomInput(rng), b: randomInput(rng), c: rng.pick(["0", "-0", "1e-300", "-5"]) }) },
  { formula: "max(a, b, c)", inputs: (rng) => ({ a: randomInput(rng), b: randomInput(rng), c: rng.pick(["0", "-0", "1e300", "5"]) }) },
  { formula: "if_zero(x, 1 / x, log(x))", inputs: (rng) => ({ x: rng.pick(["0", "1", "-1", "1e-100", "0.0", "-0"]) }) },
  { formula: "abs(x) - x", inputs: (rng) => ({ x: rng.pick(["-0", "0", "-5", "5", "-1e-20"]) }) },
  { formula: "x / 3", inputs: (rng) => ({ x: randomInput(rng) }) },
  { formula: "1 / 3 + 1 / 7", inputs: () => ({}) },
  { formula: "(1 / 3) ^ 40", inputs: () => ({}) },
  { formula: "((1e12) ^ 12) ^ 3", inputs: () => ({}) },
  { formula: "x ^ 0.5 + x ^ 1.5", inputs: (rng) => ({ x: rng.pick(["2", "0", "4", "-4", "1e-10", "100"]) }) },
];

function templateRequest(rng: Rng) {
  const template = rng.pick(TEMPLATES);
  const mode = rng.weighted([["decimal", 4], ["number", 3], ["method", 2], ["default", 1]] as const);
  const engine = mode === "method" ? METHOD_OPTIONS : mode === "default" ? engineOptionVariant(rng, "default") : engineOptionVariant(rng, mode);
  return request("engine.evaluateFormula", [template.formula, template.inputs(rng)], engine);
}

function optionsRequest(rng: Rng) {
  const variables = ["a", "b"];
  const inputs: Record<string, unknown> = { a: randomInput(rng), b: randomInput(rng) };
  const formula = rng.pick(["a + b", "a * b", "a - b", "a / b", "a", "b + 1"]);
  if (rng.chance(0.4)) inputs.c = randomInput(rng);
  if (rng.chance(0.1)) delete inputs.b;
  const kind = rng.int(0, 9);
  let evalOptions: unknown;
  switch (kind) {
    case 0:
      evalOptions = { rejectUnusedInputs: true };
      break;
    case 1:
      evalOptions = { rejectUnusedInputs: false };
      break;
    case 2:
      evalOptions = { allowedVariables: rng.pick([variables, ["a"], ["b"], [], ["a", "b", "c"], ["a", "a"]]) };
      break;
    case 3:
      evalOptions = { allowedVariables: variables, rejectUnusedInputs: rng.chance(0.5) };
      break;
    case 4:
      evalOptions = rng.pick([{ rejectUnusedInputs: "yes" }, { rejectUnusedInputs: 1 }, { rejectUnusedInputs: null }, { rejectUnusedInputs: UNDEF }, { allowedVariables: "a" }, { allowedVariables: [1] }, { allowedVariables: ["a b"] }, { allowedVariables: [UNDEF] }, { allowedVariables: UNDEF }]);
      break;
    case 5:
      evalOptions = rng.pick([{ foo: 1 }, { constructor: 1 }, PROTO_KEY, [], null, "x", 5, true, { allowedVariables: ["__proto__"] }, { allowedVariables: ["a", "constructor"] }]);
      break;
    case 6:
      evalOptions = {};
      break;
    case 7:
      evalOptions = UNDEF;
      break;
    default:
      evalOptions = { rejectUnusedInputs: rng.chance(0.5), allowedVariables: ["a", "b", "c"] };
  }
  const engine = rng.chance(0.4) ? { rejectUnusedInputs: rng.chance(0.7), ...(rng.chance(0.4) ? { numericMode: "number" } : {}) } : undefined;
  return request("engine.evaluateFormula", [formula, inputs, evalOptions], engine);
}

export const formulasArea: Area = {
  name: "formulas",
  run(context: AreaContext): void {
    const rng = context.rng;
    const heavy = { maxBytes: 8000 };
    context.fill("evaluate-decimal", context.n(340), () => randomEvaluation(rng, engineOptionVariant(rng, rng.chance(0.2) ? "default" : "decimal")), { ...heavy, okShare: 0.7 });
    context.fill("evaluate-number", context.n(300), () => randomEvaluation(rng, engineOptionVariant(rng, "number")), { ...heavy, okShare: 0.7 });
    context.fill("evaluate-method", context.n(200), () => randomEvaluation(rng, METHOD_OPTIONS), { ...heavy, okShare: 0.6 });
    context.fill("domain", context.n(200), () => templateRequest(rng), heavy);
    context.fill("options", context.n(130), () => optionsRequest(rng), heavy);
  },
};
