// The TypeScript client of the 1.0 math engine: the one typed, dependency-free
// surface through which applications call the WebAssembly module.
//
//   const engine = await loadMathEngine();             // once: fetch or read, verify, compile
//   const result = engine.evaluateModel(model);        // every call synchronous, a fresh instance each
//
// README.md beside this directory has the loading line for each host, the
// Content-Security-Policy a page needs, batching, the worker, and the costs.

export { loadMathEngine, defaultModuleUrl, PINNED_MODULE_SHA256 } from "./load.ts";
export type { LoadOptions, MathEngineSource } from "./load.ts";
export { METHODS } from "./engine.ts";
export type { BatchOutcomes, CheckFormulaMethod, EngineMethods, MathEngine, MathEngineIdentity, MethodName, Outcome, RawOutcome } from "./engine.ts";
export { createMathEngineWorker } from "./worker-proxy.ts";
export type { MathEngineAsync, WorkerLike } from "./worker-proxy.ts";
export { canonicalDecimalText, decimalTextFault, isCanonicalDecimalText, isDecimalText, toDecimalText } from "./decimal.ts";
export type { DecimalInput, DecimalText, DegreesOfFreedomText } from "./decimal.ts";
export { LOAD_FAILURE_REASONS, MathEngineDecodeError, MathEngineError, MathEngineLoadError, MathEngineTrapError } from "./errors.ts";
export type {
  ClientErrorDetail,
  ClientErrorParams,
  Diagnostic,
  DiagnosticParams,
  EngineErrorDetail,
  ErrorParams,
  LoadFailureReason,
  MathEngineErrorDetail,
  StepError,
  WorkExceededParams,
} from "./errors.ts";
export {
  BOUNDARY_LIMITS,
  CLIENT_ERROR_CODES,
  CONTRACT_VERSION,
  DIAGNOSTIC_CODES,
  ERROR_CODES,
  FORMULA_LIMITS,
  isClientErrorCode,
  isDiagnosticCode,
  isErrorCode,
  OPERATIONS,
  UNCERTAINTY_KINDS,
} from "./protocol.ts";
export type { BoundaryLimit, ClientErrorCode, DiagnosticCode, ErrorCode, FormulaLimit, Operation, UncertaintyKind } from "./protocol.ts";
export { sha256Hex, sha256Text } from "./sha256.ts";
export type * from "./types.ts";
