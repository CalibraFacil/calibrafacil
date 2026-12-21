import {
  FORMULA_LIMITS,
  MathEngineError,
  type FormulaLimitsOption,
  type MathEngine,
  type MathEngineErrorDetail,
} from "@calibra-facil/math-engine";

export const METHOD_ENGINE_PACKAGE_NAME = "@calibra-facil/math-engine";

export type MethodEngine = Pick<MathEngine, "identity" | "batch">;

export type MethodEngineIdentity = {
  packageName: typeof METHOD_ENGINE_PACKAGE_NAME;
  engineVersion: string;
  contractVersion: string;
  moduleSha256: string;
  moduleVerified: boolean;
};

export function methodEngineIdentity(
  engine: MethodEngine,
): MethodEngineIdentity {
  return {
    packageName: METHOD_ENGINE_PACKAGE_NAME,
    engineVersion: engine.identity.engineVersion,
    contractVersion: engine.identity.contractVersion,
    moduleSha256: engine.identity.moduleSha256,
    moduleVerified: engine.identity.verified,
  };
}

export type EngineFailure = MathEngineErrorDetail & {
  readonly message: string;
};

export function engineFailureOf(error: MathEngineError): EngineFailure {
  return { ...error.detail, message: error.message };
}

export const EVALUATION_FORMULA_LIMITS = {
  maxExpressionLength: FORMULA_LIMITS.maxExpressionLength.ceiling,
  maxAstDepth: FORMULA_LIMITS.maxAstDepth.ceiling,
  maxAstNodes: FORMULA_LIMITS.maxAstNodes.ceiling,
  maxIdentifierLength: FORMULA_LIMITS.maxIdentifierLength.ceiling,
  maxNumberLiteralLength: FORMULA_LIMITS.maxNumberLiteralLength.ceiling,
  maxSignificantDigits: FORMULA_LIMITS.maxSignificantDigits.ceiling,
  maxExponentMagnitude: FORMULA_LIMITS.maxExponentMagnitude.ceiling,
} as const satisfies FormulaLimitsOption;

export function engineCoverageFactorOf(
  engine: MethodEngine,
): (probability: string, degreesOfFreedom: string) => string | null {
  const known = new Map<string, string | null>();
  return (probability, degreesOfFreedom) => {
    const key = `${probability}\u0000${degreesOfFreedom}`;
    const cached = known.get(key);
    if (cached !== undefined) return cached;
    const [outcome] = engine.batch([
      {
        op: "statistics.coverageFactor",
        input: {
          coverageProbability: probability,
          degreesOfFreedom,
          degreesOfFreedomRule: "fractional",
        },
      },
    ]);
    const factor = outcome?.ok ? outcome.result.coverageFactor : null;
    known.set(key, factor);
    return factor;
  };
}
