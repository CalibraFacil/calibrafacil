// The vocabulary of the wire protocol (rust/PROTOCOL.md), written once.
//
// Every list the client knows about the module is a constant of this file:
// the operations and what each accepts, the error codes with their layer and
// parameters, the diagnostic codes with their severity and parameters, the
// uncertainty kinds, the boundary limits and the formula limits. The types the
// applications see are derived from these constants, the response decoders
// check against them at run time, and test/protocol-doc.test.ts reads the
// tables of PROTOCOL.md and fails when they and this file differ. A row added
// to PROTOCOL.md is one edit here.

/** The contract version of SPEC.md the module answers (`info.contractVersion`, the `contract` member of every input fingerprint). */
export const CONTRACT_VERSION = "1.4";

/** The sixteen operations, in the order `info` lists them, with the `options` members each accepts and whether it has an `input`. */
export const OPERATIONS = {
  info: { options: [], input: false },
  "formula.check": { options: ["formulaLimits", "tree"], input: true },
  "formula.evaluate": { options: ["formulaLimits"], input: true },
  "formula.evaluateSteps": { options: ["formulaLimits"], input: true },
  "model.evaluate": { options: ["formulaLimits", "secondOrder", "monteCarlo"], input: true },
  "model.evaluateJoint": { options: ["formulaLimits", "secondOrder", "monteCarlo"], input: true },
  "model.estimate": { options: ["formulaLimits", "secondOrder", "monteCarlo"], input: true },
  "curve.fit": { options: [], input: true },
  "uncertainty.typeA": { options: [], input: true },
  "uncertainty.typeB": { options: [], input: true },
  "statistics.coverageFactor": { options: [], input: true },
  "statistics.studentTQuantile": { options: [], input: true },
  "statistics.studentTCdf": { options: [], input: true },
  "statistics.normalQuantile": { options: [], input: true },
  "statistics.welchSatterthwaite": { options: [], input: true },
  "statistics.dominantCoverageFactor": { options: [], input: true },
} as const satisfies Readonly<Record<string, { readonly options: readonly string[]; readonly input: boolean }>>;

export type Operation = keyof typeof OPERATIONS;

/** The variants of an uncertainty source (PROTOCOL 4.5), in the order of its table. */
export const UNCERTAINTY_KINDS = ["standard", "typeA", "normal", "rectangular", "triangular", "uShaped", "custom", "trapezoidal", "curvilinearTrapezoid", "influences"] as const;

export type UncertaintyKind = (typeof UNCERTAINTY_KINDS)[number];

/** The boundary limits (PROTOCOL 10), in the order `info` lists them. */
export const BOUNDARY_LIMITS = {
  requestBytes: 16777216,
  nestingDepth: 32,
  keyBytes: 256,
  textBytes: 4096,
  shortTextBytes: 256,
  formulaBytes: 20000,
  identifierBytes: 256,
  tagBytes: 64,
  numberTokenBytes: 512,
  quantities: 256,
  variables: 256,
  terms: 256,
  observations: 10000,
  totalObservations: 100000,
  relationships: 32640,
  metadataEntries: 32,
  steps: 4096,
  stepValues: 16384,
  measurands: 64,
  averagedReadings: 1000000000,
  composedNodes: 65536,
  monteCarloMinTrials: 1000,
  monteCarloMaxTrials: 10000000,
  monteCarloMaxSignificantDigits: 4,
  monteCarloWork: 500000000,
  fitPoints: 1000,
  fitDegree: 10,
  fitRegressors: 10,
  fitEvaluations: 64,
  fitPrefixBytes: 250,
} as const;

export type BoundaryLimit = keyof typeof BOUNDARY_LIMITS;

/** The formula limits (PROTOCOL 9): the default, the ceiling a request cannot raise them above, and the minimum. */
export const FORMULA_LIMITS = {
  maxExpressionLength: { default: 2000, ceiling: 20000, minimum: 1 },
  maxAstDepth: { default: 256, ceiling: 512, minimum: 1 },
  maxAstNodes: { default: 512, ceiling: 10000, minimum: 1 },
  maxIdentifierLength: { default: 96, ceiling: 256, minimum: 1 },
  maxNumberLiteralLength: { default: 128, ceiling: 512, minimum: 1 },
  maxSignificantDigits: { default: 128, ceiling: 512, minimum: 1 },
  maxExponentMagnitude: { default: 12, ceiling: 4931, minimum: 0 },
} as const;

export type FormulaLimit = keyof typeof FORMULA_LIMITS;

/** The largest decimal exponent of a number's leading digit, and the smallest of its last non-zero digit (PROTOCOL 1). */
export const MAX_LEADING_EXPONENT = 4931;
export const MIN_LAST_DIGIT_EXPONENT = -4932;

/**
 * How one parameter of an error or a diagnostic is written: the kinds of PROTOCOL 6, `name` (kind).
 *
 * - `text`: any string (a name, a path, a found token);
 * - `decimal`: decimal text in the canonical form of SPEC 2.3 (checked);
 * - `list`: a list of text;
 * - `boolean`;
 * - `{ oneOf }`: one of a closed list of texts;
 * - a `?` suffix on a string form, or `optional: true` on `oneOf`: the parameter is absent in the cases the
 *   document states; without it, always present.
 */
export type ParamSpec =
  | "text"
  | "text?"
  | "decimal"
  | "decimal?"
  | "list"
  | "list?"
  | "boolean"
  | "boolean?"
  | { readonly oneOf: readonly string[]; readonly optional?: boolean };

type ParamsSpec = Readonly<Record<string, ParamSpec>>;

const LIMIT_NAMES = [
  "maxExpressionLength",
  "maxAstDepth",
  "maxAstNodes",
  "maxIdentifierLength",
  "maxNumberLiteralLength",
  "maxSignificantDigits",
  "maxExponentMagnitude",
] as const satisfies readonly FormulaLimit[];

const JSON_SYNTAX_REASONS = [
  "unexpected_end",
  "unexpected_character",
  "expected_key",
  "expected_colon",
  "expected_comma_or_brace",
  "expected_comma_or_bracket",
  "unterminated_string",
  "control_character",
  "invalid_escape",
  "invalid_literal",
  "invalid_number",
] as const;

/** The 50 error codes of PROTOCOL 6, in the order of its table, with the layer that raises each and its parameters. */
export const ERROR_CODES = {
  ERR_REQUEST_TOO_LARGE: { layer: "request", params: { maximum: "decimal" } },
  ERR_JSON_SYNTAX: { layer: "request", params: { offset: "decimal", reason: { oneOf: JSON_SYNTAX_REASONS } } },
  ERR_INVALID_UTF8: { layer: "request", params: { offset: "decimal" } },
  ERR_LONE_SURROGATE: { layer: "request", params: { offset: "decimal" } },
  ERR_TRAILING_DATA: { layer: "request", params: { offset: "decimal" } },
  ERR_NESTING_TOO_DEEP: { layer: "request", params: { maximum: "decimal" } },
  ERR_DUPLICATE_KEY: { layer: "request", params: { key: "text" } },
  ERR_STRING_TOO_LONG: { layer: "request", params: { maximum: "decimal" } },
  ERR_KEY_TOO_LONG: { layer: "request", params: { maximum: "decimal" } },
  ERR_WRONG_TYPE: {
    layer: "request",
    params: {
      expected: { oneOf: ["object", "array", "string", "boolean", "decimal", "metadata value"] },
      found: { oneOf: ["object", "array", "string", "number", "boolean", "null"] },
    },
  },
  ERR_UNKNOWN_FIELD: { layer: "request", params: { field: "text" } },
  ERR_MISSING_FIELD: { layer: "request", params: { field: "text" } },
  ERR_MISSING_ONE_OF: { layer: "request", params: { fields: "list" } },
  ERR_EXCLUSIVE_FIELDS: { layer: "request", params: { fields: "list" } },
  ERR_UNKNOWN_OPERATION: { layer: "request", params: { value: "text", allowed: "list" } },
  ERR_UNKNOWN_VARIANT: { layer: "request", params: { value: "text", allowed: "list" } },
  ERR_INVALID_NUMBER: { layer: "request", params: { reason: { oneOf: ["syntax", "too_long", "exponent"] }, maximum: "decimal?", minimum: "decimal?" } },
  ERR_NOT_AN_INTEGER: { layer: "request", params: {} },
  ERR_OUT_OF_RANGE: { layer: "request", params: { minimum: "decimal", maximum: "decimal" } },
  ERR_COLLECTION_TOO_LARGE: { layer: "request", params: { maximum: "decimal", scope: { oneOf: ["array", "object", "request"] } } },
  ERR_TOO_FEW_ITEMS: { layer: "request", params: { minimum: "decimal" } },
  ERR_INVALID_IDENTIFIER: {
    layer: "request",
    params: { reason: { oneOf: ["empty", "too_long", "first_character", "character"] }, maximum: "decimal?" },
  },
  ERR_DUPLICATE_ITEM: { layer: "request", params: { item: "text" } },
  ERR_INVALID_PROBABILITY: { layer: "request", params: { reason: { oneOf: ["precision"], optional: true } } },
  ERR_NOT_POSITIVE: { layer: "request", params: {} },
  ERR_NEGATIVE_VALUE: { layer: "request", params: {} },
  ERR_INVALID_LIMITS: { layer: "request", params: {} },
  ERR_INVALID_CORRELATION: { layer: "request", params: {} },
  ERR_UNKNOWN_SYMBOL: { layer: "request", params: { symbol: "text" } },
  ERR_SELF_RELATIONSHIP: { layer: "request", params: { symbol: "text" } },
  ERR_DUPLICATE_RELATIONSHIP: { layer: "request", params: { first: "text", second: "text" } },
  ERR_DERIVED_QUANTITY: { layer: "request", params: { symbol: "text" } },
  ERR_FORMULA_SYNTAX: { layer: "calculation", params: { position: "decimal", found: "text" } },
  ERR_FORMULA_LIMIT: { layer: "calculation", params: { limit: { oneOf: LIMIT_NAMES }, maximum: "decimal" } },
  ERR_UNKNOWN_IDENTIFIER: { layer: "calculation", params: { identifier: "text", identifiers: "list" } },
  ERR_UNKNOWN_FUNCTION: { layer: "calculation", params: { function: "text" } },
  ERR_WRONG_ARITY: { layer: "calculation", params: { function: "text", minimum: "decimal", maximum: "decimal?", found: "decimal" } },
  ERR_UNUSED_QUANTITY: { layer: "calculation", params: { symbol: "text" } },
  ERR_DOMAIN: { layer: "calculation", params: { function: "text", argument: "decimal" } },
  ERR_DIVISION_BY_ZERO: { layer: "calculation", params: {} },
  ERR_WORK_EXCEEDED: { layer: "calculation", params: { maximumTrials: "decimal?", trials: "decimal?" } },
  ERR_ROUNDING_UNDECIDED: { layer: "calculation", params: { function: "text" } },
  ERR_RESULT_RANGE: { layer: "calculation", params: {} },
  ERR_NON_DIFFERENTIABLE_MODEL: { layer: "calculation", params: { function: "text", quantity: "text" } },
  ERR_DERIVATIVE_UNDEFINED: { layer: "calculation", params: { function: "text", quantity: "text" } },
  ERR_INVALID_COVARIANCE: { layer: "calculation", params: { first: "text", second: "text" } },
  ERR_COVARIANCE_NOT_PSD: { layer: "calculation", params: { symbol: "text" } },
  ERR_DEGREES_OF_FREEDOM_BELOW_ONE: { layer: "calculation", params: { degreesOfFreedom: "decimal" } },
  ERR_DEPENDENCY_FAILED: { layer: "calculation", params: { step: "text" } },
  ERR_SINGULAR_DESIGN: { layer: "calculation", params: { parameters: "decimal" } },
  ERR_INTERNAL: { layer: "calculation", params: { site: "text" } },
} as const satisfies Readonly<Record<string, { readonly layer: "request" | "calculation"; readonly params: ParamsSpec }>>;

export type ErrorCode = keyof typeof ERROR_CODES;

/** The 26 diagnostic codes of PROTOCOL 7, in the order of its table, with the severity each always has and its parameters. */
export const DIAGNOSTIC_CODES = {
  DIAG_ZERO_COMBINED_UNCERTAINTY: { severity: "warning", params: {} },
  DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE: { severity: "warning", params: { effectiveDegreesOfFreedom: "decimal" } },
  DIAG_EXPLICIT_SENSITIVITY: { severity: "info", params: { quantity: "text" } },
  DIAG_NON_SMOOTH_MODEL: { severity: "warning", params: { functions: "list" } },
  DIAG_COVARIANCE_TERMS_INCLUDED: { severity: "info", params: { count: "decimal" } },
  DIAG_DEGREES_OF_FREEDOM_CORRELATED: { severity: "info", params: {} },
  DIAG_COVERAGE_FACTOR_FIXED: { severity: "info", params: { coverageFactor: "decimal" } },
  DIAG_TYPE_A_ESTIMATE_GIVEN: { severity: "info", params: { quantity: "text" } },
  DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: {
    severity: "warning",
    params: {
      quantity: "text",
      distribution: { oneOf: ["rectangular", "triangular", "uShaped"] },
      share: "decimal",
      ratio: "decimal",
      coverageFactor: "decimal?",
      convolutionCoverageFactor: "decimal?",
      distributionFactorCoverage: "decimal?",
    },
  },
  DIAG_SECOND_ORDER_SIGNIFICANT: { severity: "warning", params: { relativeIncrease: "decimal" } },
  DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE: { severity: "warning", params: { quantity: "text" } },
  DIAG_SECOND_ORDER_CORRELATED_INPUTS: { severity: "info", params: { count: "decimal", quantities: "list" } },
  DIAG_SECOND_ORDER_KURTOSIS_ASSUMED: { severity: "info", params: { quantities: "list" } },
  DIAG_SECOND_ORDER_UNAVAILABLE: { severity: "info", params: { reason: { oneOf: ["undefined", "overflow", "precision"] } } },
  DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT: { severity: "info", params: { quantities: "list" } },
  DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: { severity: "warning", params: { variance: "decimal" } },
  DIAG_SECOND_ORDER_RATIO_UNDEFINED: { severity: "info", params: {} },
  DIAG_MONTE_CARLO_NOT_VALIDATED: {
    severity: "warning",
    params: { against: { oneOf: ["gum", "secondOrder"] }, dLow: "decimal", dHigh: "decimal", delta: "decimal", deltaBasis: { oneOf: ["gum", "secondOrder", "monteCarlo"] }, standardErrorLow: "decimal", standardErrorHigh: "decimal", sideLow: { oneOf: ["inside", "outside", "equal"] }, sideHigh: { oneOf: ["inside", "outside", "equal"] }, stateLow: { oneOf: ["within", "undecided", "beyond"] }, stateHigh: { oneOf: ["within", "undecided", "beyond"] } },
  },
  DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE: {
    severity: "warning",
    params: { against: { oneOf: ["gum", "secondOrder"] }, dLow: "decimal", dHigh: "decimal", delta: "decimal", deltaBasis: { oneOf: ["gum", "secondOrder", "monteCarlo"] }, standardErrorLow: "decimal", standardErrorHigh: "decimal", sideLow: { oneOf: ["inside", "outside", "equal"] }, sideHigh: { oneOf: ["inside", "outside", "equal"] }, stateLow: { oneOf: ["within", "undecided", "beyond"] }, stateHigh: { oneOf: ["within", "undecided", "beyond"] } },
  },
  DIAG_MONTE_CARLO_NOT_STABILIZED: { severity: "warning", params: { trials: "decimal", reason: { oneOf: ["trialCap", "work"] } } },
  DIAG_MONTE_CARLO_MOMENTS_UNDEFINED: { severity: "info", params: { quantity: "text", degreesOfFreedom: "decimal" } },
  DIAG_MONTE_CARLO_UNDEFINED_DRAWS: { severity: "warning", params: { count: "decimal", trials: "decimal" } },
  DIAG_MONTE_CARLO_NORMAL_MARGINALS: { severity: "warning", params: { quantities: "list" } },
  DIAG_FIT_SHARED_DEGREES_OF_FREEDOM: { severity: "warning", params: { degreesOfFreedom: "decimal", observations: "decimal" } },
  DIAG_FIT_QUANTITIES_OMITTED: { severity: "info", params: { points: "decimal", maximum: "decimal" } },
  DIAG_MONTE_CARLO_UNAVAILABLE: { severity: "warning", params: { reason: { oneOf: ["precision", "overflow", "undefined"] } } },
} as const satisfies Readonly<Record<string, { readonly severity: "info" | "warning"; readonly params: ParamsSpec }>>;

export type DiagnosticCode = keyof typeof DIAGNOSTIC_CODES;

/**
 * The faults the client finds in a request before it reaches the module: values JSON cannot carry, or that the
 * conversion to UTF-8 would change, and a number where the protocol keeps text (a quantity's metadata). The engine
 * never sees these requests, so these codes are the client's own; they have the same shape as the engine's (`code`,
 * `path` in the request's path syntax, `params`).
 */
export const CLIENT_ERROR_CODES = {
  /** A JavaScript number that is not finite (`NaN`, `Infinity`, `-Infinity`): JSON has no text for it. */
  CLIENT_NOT_FINITE: { params: { value: { oneOf: ["NaN", "Infinity", "-Infinity"] } } },
  /** A string (a value or a member name) holds a UTF-16 code unit D800-DFFF without its partner; UTF-8 cannot carry it. */
  CLIENT_LONE_SURROGATE: { params: { index: "decimal" } },
  /** A value JSON cannot carry as it is: `undefined` in an array, a function, a symbol, an object that is not a plain object or an array. */
  CLIENT_UNSUPPORTED_VALUE: { params: { type: "text" } },
  /** The request holds itself. */
  CLIENT_CYCLE: { params: {} },
  /** Reading a member threw (a getter, a proxy); the error thrown is the `cause`. */
  CLIENT_UNREADABLE: { params: {} },
  /** The request nests deeper than the client walks (the engine's own limit, `nestingDepth`, is far below). */
  CLIENT_NESTING_TOO_DEEP: { params: { maximum: "decimal" } },
  /** `toDecimalText` was given text that is not a number the engine accepts; the reason and the bound are those `ERR_INVALID_NUMBER` would give. */
  CLIENT_INVALID_DECIMAL: { params: { reason: { oneOf: ["syntax", "too_long", "exponent"] }, maximum: "decimal?", minimum: "decimal?" } },
  /** A raw request text holds a line feed: the module reads one request per line. Only `engine.raw` can meet it. */
  CLIENT_LINE_BREAK: { params: { index: "decimal" } },
  /**
   * A number (or a bigint) as a value of a quantity's `metadata` in `model.evaluate`: metadata values are text, booleans
   * or `null` (PROTOCOL 4.1), so that no response holds a JSON number. Write it as a string. The engine would answer
   * `ERR_WRONG_TYPE` (`expected` `metadata value`, `found` `number`) at the same path; the client says it first, without a call.
   */
  CLIENT_METADATA_NUMBER: { params: {} },
} as const satisfies Readonly<Record<string, { readonly params: ParamsSpec }>>;

export type ClientErrorCode = keyof typeof CLIENT_ERROR_CODES;

/** The depth the client's request writer walks before it refuses (`CLIENT_NESTING_TOO_DEEP`); the module refuses at `nestingDepth`. */
export const CLIENT_MAX_DEPTH = 64;

function hasKey<T extends object>(table: T, key: string): key is Extract<keyof T, string> {
  return Object.prototype.hasOwnProperty.call(table, key);
}

export function isOperation(value: string): value is Operation {
  return hasKey(OPERATIONS, value);
}

export function isErrorCode(value: string): value is ErrorCode {
  return hasKey(ERROR_CODES, value);
}

export function isDiagnosticCode(value: string): value is DiagnosticCode {
  return hasKey(DIAGNOSTIC_CODES, value);
}

export function isClientErrorCode(value: string): value is ClientErrorCode {
  return hasKey(CLIENT_ERROR_CODES, value);
}

export function isUncertaintyKind(value: string): value is UncertaintyKind {
  return UNCERTAINTY_KINDS.some((kind) => kind === value);
}

export function isBoundaryLimit(value: string): value is BoundaryLimit {
  return hasKey(BOUNDARY_LIMITS, value);
}

export function isFormulaLimit(value: string): value is FormulaLimit {
  return hasKey(FORMULA_LIMITS, value);
}
