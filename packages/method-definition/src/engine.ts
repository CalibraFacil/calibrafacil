import {
  FORMULA_LIMITS,
  loadMathEngine,
  MathEngineError,
  type FormulaLimitsOption,
  type LoadOptions,
  type MathEngine,
  type MathEngineErrorDetail,
  type MathEngineSource,
} from "@calibra-facil/math-engine/client";

export const METHOD_ENGINE_PACKAGE_NAME = "@calibra-facil/math-engine";

export type MethodEngine = Pick<MathEngine, "identity" | "batch">;

export function loadMethodEngine(
  source?: MathEngineSource,
  options?: LoadOptions,
): Promise<MathEngine> {
  return loadMathEngine(source, options);
}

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
