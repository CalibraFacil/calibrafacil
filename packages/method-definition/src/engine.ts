import {
  FORMULA_LIMITS,
  MathEngineError,
  type FormulaLimitsOption,
  type MathEngine,
  type MathEngineErrorDetail,
} from "@calibra-facil/math-engine";

import {
  DEGREES_OF_FREEDOM_BELOW_ONE,
  type CoverageFactorOf,
} from "@calibra-facil/shared/decimal";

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

export function engineCoverageFactorOf(engine: MethodEngine): CoverageFactorOf {
  const known = new Map<string, ReturnType<CoverageFactorOf>>();
  return (probability, degreesOfFreedom, rule) => {
    const key = `${probability}\u0000${degreesOfFreedom}\u0000${rule}`;
    const cached = known.get(key);
    if (cached !== undefined) return cached;
    const [outcome] = engine.batch([
      {
        op: "statistics.coverageFactor",
        input: {
          coverageProbability: probability,
          degreesOfFreedom,
          degreesOfFreedomRule: rule,
        },
      },
    ]);
    const statement: ReturnType<CoverageFactorOf> = outcome?.ok
      ? {
          coverageFactor: outcome.result.coverageFactor,
          coverageDegreesOfFreedom: outcome.result.coverageDegreesOfFreedom,
        }
      : outcome?.error.code === "ERR_DEGREES_OF_FREEDOM_BELOW_ONE"
        ? DEGREES_OF_FREEDOM_BELOW_ONE
        : null;
    known.set(key, statement);
    return statement;
  };
}
