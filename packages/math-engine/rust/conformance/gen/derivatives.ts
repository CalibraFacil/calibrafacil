/**
 * derivatives: symbolicDerivative (an AST in, an AST or null out) and
 * numericalDerivative (the five-point stencil, and the central difference it
 * falls back to), on random formulas and on the power rule's special exponents.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ALL_FUNCTIONS, SMOOTH_FUNCTIONS, VARIABLE_NAMES, astSize, formulaVariables, randomAst, type Ast, type FormulaConfig } from "./formula.js";
import { INF, NAN, wireNumber } from "./common.js";

const SPECIAL_EXPONENTS = ["1.1", "0.5", "2.5", "1e20", "1e999", "123456789012345678901234567890", "0.1e1", "3.00", "1e-5", "1e13", "00002", ".5", "5.", "1E2", "2", "3", "1", "0", "10", "0.3333333333333333", "1e12", "1e-12", "7.000000000000001", "1".repeat(130), "-0"];

function config(rng: Rng, functions: readonly string[]): FormulaConfig {
  return { variables: VARIABLE_NAMES.slice(0, rng.int(1, 3)), maxDepth: rng.int(1, 3), functions, call: 0.35, variableShare: 0.7, integerPowers: rng.chance(0.3) };
}

function powerOfVariable(rng: Rng): Ast {
  const raw = rng.pick(SPECIAL_EXPONENTS);
  return {
    kind: "BinaryExpression",
    operator: "^",
    left: rng.chance(0.8) ? { kind: "Variable", name: "x" } : { kind: "BinaryExpression", operator: "+", left: { kind: "Variable", name: "x" }, right: { kind: "NumberLiteral", raw: "1" } },
    right: rng.chance(0.2) ? { kind: "UnaryExpression", operator: "-", argument: { kind: "NumberLiteral", raw } } : { kind: "NumberLiteral", raw },
  };
}

function genEstimates(rng: Rng, variables: readonly string[], positive: boolean): Record<string, unknown> {
  const estimates: Record<string, unknown> = {};
  for (const name of variables) {
    const base = rng.pick([0.5, 1, 2, 3.7, 10, 0.1, 25, 100, 1e-3, 1e3, 7.25, 0.3, 45, 1.5707963267948966, 1e6, 1e-6]);
    estimates[name] = wireNumber(positive || rng.chance(0.7) ? base : -base);
  }
  return estimates;
}

export const derivativesArea: Area = {
  name: "derivatives",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill(
      "symbolic",
      context.n(350),
      () => {
        const kind = rng.weighted([["random", 60], ["power", 22], ["smooth", 18]] as const);
        const ast: Ast = kind === "power" ? powerOfVariable(rng) : randomAst(rng, config(rng, kind === "smooth" ? SMOOTH_FUNCTIONS : ALL_FUNCTIONS));
        const variables = [...formulaVariables(ast)];
        const variable = variables.length === 0 || rng.chance(0.08) ? rng.pick(["x", "q", "a", "constructor"]) : kind === "power" ? "x" : rng.pick(variables);
        return request("internal.symbolicDerivative", [ast, variable]);
      },
      { maxBytes: 8000 },
    );
    context.fill(
      "numerical",
      context.n(200),
      () => {
        const kind = rng.weighted([["random", 55], ["power", 15], ["smooth", 30]] as const);
        const ast: Ast = kind === "power" ? powerOfVariable(rng) : randomAst(rng, config(rng, kind === "smooth" ? SMOOTH_FUNCTIONS : ALL_FUNCTIONS));
        if (astSize(ast) > 40) return null;
        const variables = [...formulaVariables(ast)];
        if (kind === "power") variables.push("x");
        const present = [...new Set(variables)];
        if (present.length === 0) return null;
        const variable = rng.pick(present);
        const estimates = genEstimates(rng, present, kind !== "random");
        const options: Record<string, unknown> = { maxExponentMagnitude: rng.pick([12, 12, 12, 5, 400]), decimalPrecision: rng.pick([16, 16, 6, 21]) };
        const stepKind = rng.weighted([["none", 4], ["relative", 3], ["step", 4], ["oddStep", 1]] as const);
        if (stepKind === "relative") options.relativeStep = rng.pick([1e-6, 1e-3, 1e-9, 1e-12, 0.1, 1e-4]);
        else if (stepKind === "step") options.step = rng.pick([1e-6, 1e-3, 0.5, 1, 0.1, 1e-9, 1e-12, 2]);
        else if (stepKind === "oddStep") options.step = rng.pick([0, wireNumber(-1), NAN, INF, "1", null]);
        return request("internal.numericalDerivative", [ast, variable, estimates, options]);
      },
      { maxBytes: 8000, okShare: 0.85 },
    );
  },
};
