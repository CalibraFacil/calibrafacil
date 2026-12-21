// The deepest requests the engine accepts, one per path that walks a depth:
// JSON nested to `nestingDepth` (and one level past it), formulas at the
// ceilings of `maxAstDepth` and `maxAstNodes` through every operation that
// reads a formula (check with its tree, evaluate, the sensitivities, the
// second-order assessment, Monte Carlo), and a worksheet of chained steps at
// `maxSteps`. No layer of the engine recurses on its input (PROTOCOL.md
// section 1), so none of these should need much of the module's stack; the
// stack probe (stack-probe.ts) measures how much each does use.

import { BOUNDARY_LIMITS, FORMULA_LIMITS } from "../src/protocol.ts";

export interface DeepRequest {
  readonly name: string;
  readonly text: string;
}

export const NESTING_DEPTH = BOUNDARY_LIMITS.nestingDepth;
const MAX_STEPS = BOUNDARY_LIMITS.steps;
const AST_DEPTH = FORMULA_LIMITS.maxAstDepth.ceiling;
const AST_NODES = FORMULA_LIMITS.maxAstNodes.ceiling;
const EXPRESSION_LENGTH = FORMULA_LIMITS.maxExpressionLength.ceiling;

const CEILINGS = {
  maxExpressionLength: EXPRESSION_LENGTH,
  maxAstDepth: AST_DEPTH,
  maxAstNodes: AST_NODES,
};

/** JSON nested `depth` levels: arrays in `input` before the operation is named, which the reader walks before the request is typed. */
export function jsonNesting(depth: number): string {
  return `{"input":${"[".repeat(depth - 1)}${"]".repeat(depth - 1)},"op":"info"}`;
}

/** `-(-(…(x)…))`: a chain of negations `depth` nodes deep. */
function negations(depth: number): string {
  return `${"-(".repeat(depth - 1)}x${")".repeat(depth - 1)}`;
}

/** `sqrt(sqrt(…(x)…))`. */
function calls(depth: number): string {
  return `${"sqrt(".repeat(depth - 1)}x${")".repeat(depth - 1)}`;
}

/** `x^(x^(…))`, right-nested powers. */
function powers(depth: number): string {
  const levels = Math.floor((depth - 1) / 2);
  return `${"x^(".repeat(levels)}x${")".repeat(levels)}`;
}

/** `((x + x) + x) + …`: a left-nested sum as long as the node ceiling and the depth ceiling allow. */
function sum(nodes: number, depth: number): string {
  const terms = Math.min(Math.floor((nodes + 1) / 2), depth);
  return Array.from({ length: terms }, () => "x").join(" + ");
}

/** A balanced sum of products over many quantities, as large as the node ceiling allows. */
function balanced(nodes: number): { formula: string; symbols: string[] } {
  const symbols = Array.from({ length: 256 }, (_, index) => `q${index}`);
  const products = Math.floor((nodes + 1) / 4);
  let terms = Array.from({ length: products }, (_, index) => `${symbols[index % 256] ?? "q0"}*${symbols[(index * 37 + 11) % 256] ?? "q0"}`);
  while (terms.length > 1) {
    const next: string[] = [];
    for (let index = 0; index < terms.length; index += 2) next.push(index + 1 < terms.length ? `(${terms[index] ?? ""}+${terms[index + 1] ?? ""})` : (terms[index] ?? ""));
    terms = next;
  }
  return { formula: terms[0] ?? "q0", symbols };
}

function evaluate(name: string, formula: string, x: string): DeepRequest {
  return { name, text: JSON.stringify({ op: "formula.evaluate", options: { formulaLimits: CEILINGS }, input: { formula, values: { x } } }) };
}

function model(name: string, formula: string, options: Record<string, unknown>): DeepRequest {
  return {
    name,
    text: JSON.stringify({
      op: "model.evaluate",
      options: { formulaLimits: CEILINGS, ...options },
      input: {
        formula,
        quantities: { x: { estimate: "1.0001", uncertainty: { kind: "standard", standardUncertainty: "0.0001" } } },
        coverageProbability: "0.95", degreesOfFreedomRule: "fractional",
      },
    }),
  };
}

export function deepRequests(): DeepRequest[] {
  const wide = balanced(Math.min(AST_NODES, Math.floor(EXPRESSION_LENGTH / 6)));
  const steps = Array.from({ length: MAX_STEPS }, (_, index) => ({ name: `s${index}`, formula: index === 0 ? "v + 1" : `s${index - 1} * 1.0001 + v` }));
  return [
    { name: `JSON nested ${NESTING_DEPTH} deep (the limit)`, text: jsonNesting(NESTING_DEPTH) },
    { name: `JSON nested ${NESTING_DEPTH + 1} deep (refused)`, text: jsonNesting(NESTING_DEPTH + 1) },
    { name: `formula.check, negations ${AST_DEPTH} deep, with the tree`, text: JSON.stringify({ op: "formula.check", options: { formulaLimits: CEILINGS }, input: { formula: negations(AST_DEPTH) } }) },
    { name: `formula.check, calls ${AST_DEPTH} deep, with the tree`, text: JSON.stringify({ op: "formula.check", options: { formulaLimits: CEILINGS }, input: { formula: calls(AST_DEPTH) } }) },
    evaluate(`formula.evaluate, negations ${AST_DEPTH} deep`, negations(AST_DEPTH), "0.5"),
    evaluate(`formula.evaluate, sqrt ${AST_DEPTH} deep`, calls(AST_DEPTH), "2"),
    evaluate(`formula.evaluate, powers ${AST_DEPTH} deep`, powers(AST_DEPTH), "1"),
    evaluate(`formula.evaluate, a sum of ${AST_DEPTH} terms`, sum(AST_NODES, AST_DEPTH), "1.5"),
    model(`model.evaluate, sqrt ${AST_DEPTH} deep, second order`, calls(AST_DEPTH), {}),
    model(`model.evaluate, negations ${AST_DEPTH} deep, Monte Carlo`, negations(AST_DEPTH), { secondOrder: false, monteCarlo: { kind: "fixed", trials: 1000, seed: 1 } }),
    model(`model.evaluate, a sum of ${AST_DEPTH} terms, second order and Monte Carlo`, sum(AST_NODES, AST_DEPTH), { monteCarlo: { kind: "fixed", trials: 1000, seed: 2 } }),
    {
      name: `model.evaluate, ${wide.formula.length} characters over 256 quantities, second order`,
      text: JSON.stringify({
        op: "model.evaluate",
        options: { formulaLimits: CEILINGS },
        input: {
          formula: wide.formula,
          quantities: Object.fromEntries(wide.symbols.map((symbol, index) => [symbol, { estimate: `1.${index}`, uncertainty: { kind: "standard", standardUncertainty: "0.001" } }])),
          coverageProbability: "0.95", degreesOfFreedomRule: "fractional",
        },
      }),
    },
    { name: `formula.evaluateSteps, ${MAX_STEPS} chained steps`, text: JSON.stringify({ op: "formula.evaluateSteps", input: { values: { v: "0.5" }, steps } }) },
  ];
}
