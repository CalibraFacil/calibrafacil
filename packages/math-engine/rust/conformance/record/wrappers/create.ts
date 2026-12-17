import type { CompiledFormula } from "../../../../src/formula/compiled.js";
import { createCalculationEngine as realCreate } from "../../../../src/engine/create.js";
import type { CalculationEngine } from "../../../../src/engine/create.js";
import { engineContext, noteCompiled, observe } from "../recorder.js";

export type { CalculationEngine } from "../../../../src/engine/create.js";

type CreateArguments = Parameters<typeof realCreate>;

function projectCompiled(value: unknown): unknown {
  const compiled = value as CompiledFormula;
  return { metadata: compiled.metadata(), ast: compiled.ast };
}

/**
 * The engine's creation is recorded as normalizeEngineOptions (it is the only
 * check the factory makes), and each method of the engine it returns as the
 * engine.* op with the options the factory was given.
 */
export function createCalculationEngine(...args: CreateArguments): CalculationEngine {
  const engine = observe("normalizeEngineOptions", undefined, args, () => realCreate(...args), (value) => (value as CalculationEngine).options) as CalculationEngine;
  const context = engineContext(args.length > 0, args[0], engine.options);
  const wrapped: CalculationEngine = {
    options: engine.options,
    compileFormula: (...a: Parameters<CalculationEngine["compileFormula"]>) => {
      const compiled = observe("engine.compileFormula", context, a, () => engine.compileFormula(...a), projectCompiled) as CompiledFormula;
      noteCompiled(compiled, context, a[1]);
      return compiled;
    },
    evaluateFormula: (...a: Parameters<CalculationEngine["evaluateFormula"]>) =>
      observe("engine.evaluateFormula", context, a, () => engine.evaluateFormula(...a)) as ReturnType<CalculationEngine["evaluateFormula"]>,
    evaluateMeasurementModel: (...a: Parameters<CalculationEngine["evaluateMeasurementModel"]>) =>
      observe("engine.evaluateMeasurementModel", context, a, () => engine.evaluateMeasurementModel(...a)) as ReturnType<CalculationEngine["evaluateMeasurementModel"]>,
  };
  return Object.freeze(wrapped);
}
