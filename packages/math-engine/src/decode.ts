// The response decoders: the module is the trust boundary, so every response
// is read member by member before an application sees it.
//
// A decoder takes what `JSON.parse` gave and builds the typed value, checking
// the shape (no member missing, none the protocol does not name), the type of
// each member, every number (canonical decimal text, SPEC 2.3), every code
// (one of protocol.ts's) and every parameter (protocol.ts's description of the
// code). Anything else is a `MathEngineDecodeError` that names the place in the
// response. Since the module and this client ship together, a failure here
// is a defect of one of them; the test suites run every response of the
// oracle corpus through these decoders, which keeps the two in agreement.

import { isCanonicalDecimalText } from "./decimal.ts";
import type { DecimalText, DegreesOfFreedomText } from "./decimal.ts";
import { MathEngineDecodeError } from "./errors.ts";
import { ownMember } from "./own.ts";
import type { Diagnostic, EngineErrorDetail, StepError } from "./errors.ts";
import {
  BOUNDARY_LIMITS,
  DIAGNOSTIC_CODES,
  ERROR_CODES,
  FORMULA_LIMITS,
  isBoundaryLimit,
  isDiagnosticCode,
  isErrorCode,
  isFormulaLimit,
  isOperation,
  isUncertaintyKind,
  OPERATIONS,
} from "./protocol.ts";
import type { BoundaryLimit, FormulaLimit, Operation, ParamSpec } from "./protocol.ts";
import type {
  BudgetEntry,
  CdfResult,
  CoverageFactorResult,
  DominantCoverageFactorResult,
  EstimateResult,
  FitFitted,
  FitParameter,
  FitPrediction,
  FitQuantity,
  FitResult,
  FormulaCheckResult,
  FormulaCheckResultWithoutTree,
  FormulaEvaluateResult,
  FormulaEvaluateStepsResult,
  InfoResult,
  JointMonteCarloResult,
  JointResult,
  MeasurandResult,
  MetadataValue,
  ModelResult,
  MonteCarloDeltaBasis,
  MonteCarloEndpointState,
  MonteCarloInterval,
  MonteCarloResult,
  MonteCarloSide,
  MonteCarloValidation,
  MonteCarloVerdict,
  OperationTypes,
  Provenance,
  QuantileResult,
  SecondOrderResult,
  StepOutcome,
  SyntaxNode,
  TypeAResult,
  TypeBResult,
  WelchSatterthwaiteResult,
} from "./types.ts";

/**
 * The module a result came from, as the host knows it (SPEC 9, PROTOCOL 8.2): its SHA-256, and whether this process
 * computed that digest from the bytes it compiled (`verified`) or was told it by the caller (a compiled module).
 */
export interface ModuleRecord {
  readonly sha256: string;
  readonly verified: boolean;
}

/** What the response to a request must hold beyond its operation's members, read from what the writer wrote. */
export interface ResponseExpectation {
  /** A `formula.check` result holds `tree` unless `options.tree` was written `false`. */
  readonly tree: boolean;
}

export const DEFAULT_EXPECTATION: ResponseExpectation = Object.freeze({ tree: true });

/** A place in the response, built only into text when a decoder fails. */
export type Path = { readonly parent: Path; readonly key: string | number } | undefined;

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function pathText(path: Path): string {
  const keys: (string | number)[] = [];
  for (let at = path; at !== undefined; at = at.parent) keys.push(at.key);
  let written = "";
  for (let index = keys.length - 1; index >= 0; index -= 1) {
    const key = keys[index];
    if (typeof key === "number") written += `[${key}]`;
    else if (key !== undefined && IDENTIFIER.test(key)) written += written === "" ? key : `.${key}`;
    else written += `[${JSON.stringify(key)}]`;
  }
  return written;
}

function child(parent: Path, key: string | number): Path {
  return { parent, key };
}

function fail(path: Path, problem: string): never {
  throw new MathEngineDecodeError(pathText(path), problem);
}

function describe(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "an array";
  if (typeof value === "string") return `the string ${JSON.stringify(value.length > 80 ? `${value.slice(0, 80)}…` : value)}`;
  return typeof value === "object" ? "an object" : `${typeof value} ${String(value)}`;
}

type Members = Record<string, unknown>;

function isMembers(value: unknown): value is Members {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** An object with every member of `required`, any of `optional`, and nothing else. */
function object(value: unknown, path: Path, required: readonly string[], allowed: readonly string[] = []): Members {
  if (!isMembers(value)) fail(path, `expected an object, found ${describe(value)}`);
  for (const name of required) if (!Object.prototype.hasOwnProperty.call(value, name)) fail(child(path, name), "missing");
  for (const name of Object.keys(value)) {
    if (!required.includes(name) && !allowed.includes(name)) fail(child(path, name), "a member the protocol does not name here");
  }
  return value;
}

/** An object whose member names are data (a symbol → its entry), not names the protocol fixes: any name is accepted. */
function dictionary(value: unknown, path: Path): Members {
  if (!isMembers(value)) fail(path, `expected an object, found ${describe(value)}`);
  return value;
}

function array(value: unknown, path: Path): readonly unknown[] {
  if (!Array.isArray(value)) fail(path, `expected an array, found ${describe(value)}`);
  return value;
}

function text(value: unknown, path: Path): string {
  if (typeof value !== "string") fail(path, `expected a string, found ${describe(value)}`);
  return value;
}

function flag(value: unknown, path: Path): boolean {
  if (typeof value !== "boolean") fail(path, `expected a boolean, found ${describe(value)}`);
  return value;
}

function decimal(value: unknown, path: Path): DecimalText {
  const found = text(value, path);
  if (!isCanonicalDecimalText(found)) fail(path, `expected canonical decimal text, found ${describe(found)}`);
  return found;
}

function degreesOfFreedom(value: unknown, path: Path): DegreesOfFreedomText {
  return value === "Infinity" ? "Infinity" : decimal(value, path);
}

function nullableDecimal(value: unknown, path: Path): DecimalText | null {
  return value === null ? null : decimal(value, path);
}

function texts(value: unknown, path: Path): readonly string[] {
  return array(value, path).map((item, index) => text(item, child(path, index)));
}

/** Reads `members[name]` with `read` when it is present; the result is spread into an object literal. */
function optional<K extends string, T>(members: Members, name: K, path: Path, read: (value: unknown, path: Path) => T): { [P in K]?: T } {
  if (!Object.prototype.hasOwnProperty.call(members, name)) return {};
  const value = read(members[name], child(path, name));
  const entry: { [P in K]?: T } = {};
  entry[name] = value;
  return entry;
}

const HEX_DIGEST = /^[0-9a-f]{64}$/;

function digest(value: unknown, path: Path): string {
  const found = text(value, path);
  if (!HEX_DIGEST.test(found)) fail(path, `expected 64 lower-case hexadecimal digits, found ${describe(found)}`);
  return found;
}

/**
 * The members of every object of a response (PROTOCOL 3, 5, 6, 7): `required` must be there, `optional` may be,
 * nothing else may. The decoders read them from here, and test/protocol-doc.test.ts checks that PROTOCOL.md names
 * each one.
 */
export const MEMBERS = {
  success: { required: ["ok", "result"] },
  refusal: { required: ["ok", "error"] },
  error: { required: ["code", "path", "params", "message"] },
  diagnostic: { required: ["code", "severity", "params"] },
  build: { required: ["engineVersion"] },
  provenance: { required: ["diagnostics", "inputFingerprint", "resultFingerprint", "build"] },
  info: { required: ["contractVersion", "engineVersion", "operations", "limits", "formulaLimits"] },
  infoFormulaLimits: { required: ["default", "ceiling"] },
  literal: { required: ["kind", "value"] },
  variable: { required: ["kind", "name"] },
  negate: { required: ["kind", "operand"] },
  binary: { required: ["kind", "operator", "left", "right"] },
  call: { required: ["kind", "function", "arguments"] },
  formulaCheck: { required: ["variables", "nodeCount", "depth", "normalForm"], optional: ["tree"] },
  formulaEvaluate: { required: ["value"] },
  formulaEvaluateSteps: { required: ["steps"] },
  stepValue: { required: ["name", "value"] },
  stepError: { required: ["name", "error"] },
  model: {
    required: ["value", "combinedVariance", "combinedStandardUncertainty", "effectiveDegreesOfFreedom", "coverageFactor", "expandedUncertainty", "budget"],
    optional: ["coverageProbability", "coverageDegreesOfFreedom", "secondOrder", "monteCarlo"],
  },
  joint: { required: ["measurands", "covariance", "correlation"], optional: ["monteCarlo"] },
  measurand: {
    required: [
      "name",
      "value",
      "combinedVariance",
      "combinedStandardUncertainty",
      "effectiveDegreesOfFreedom",
      "coverageFactor",
      "expandedUncertainty",
      "budget",
      "diagnostics",
      "inputFingerprint",
      "resultFingerprint",
    ],
    optional: ["coverageProbability", "coverageDegreesOfFreedom", "secondOrder", "monteCarlo"],
  },
  jointMonteCarlo: { required: ["trials", "validTrials", "seed", "work", "workLimit", "covariance", "covarianceStandardError"] },
  estimate: { required: ["trialWork", "trialWorkBound", "trials", "workLimit", "maximumWork"] },
  estimateUnavailable: { required: ["unavailable"] },
  dominantCoverageFactor: { required: ["convolutionCoverageFactor", "distributionCoverageFactor", "distributionFactorCoverage"] },
  budget: {
    required: ["symbol", "kind", "estimate", "variance", "standardUncertainty", "degreesOfFreedom", "sensitivity", "contribution", "share"],
    optional: ["unit", "source", "certificateId", "calibrationDate", "notes", "metadata"],
  },
  secondOrder: { required: ["estimateShift", "variance", "standardUncertainty", "relativeIncrease"] },
  monteCarlo: {
    required: ["trials", "seed", "work", "workLimit", "median", "symmetricInterval", "shortestInterval"],
    optional: ["stabilized", "trialCap", "tolerance", "achievedTolerance", "mean", "standardDeviation", "skewness", "excessKurtosis", "againstGum", "againstSecondOrder"],
  },
  interval: { required: ["low", "high"] },
  validation: { required: ["dLow", "dHigh", "delta", "deltaBasis", "standardErrorLow", "standardErrorHigh", "sideLow", "sideHigh", "stateLow", "stateHigh", "verdict"] },
  fit: {
    required: ["parameters", "covariance", "correlation", "degreesOfFreedom", "residualDegreesOfFreedom", "residualSumOfSquares", "predictions", "fitted"],
    optional: ["residualStandardDeviation", "rSquared", "quantities"],
  },
  fitFitted: { required: ["value", "standardUncertainty", "residual"], optional: ["coverageFactor", "coverageDegreesOfFreedom", "expandedUncertainty"] },
  fitParameter: { required: ["name", "value", "standardUncertainty"] },
  fitPredictionX: { required: ["x", "value", "standardUncertainty"], optional: ["coverageFactor", "coverageDegreesOfFreedom", "expandedUncertainty"] },
  fitPredictionRegressors: { required: ["regressors", "value", "standardUncertainty"], optional: ["coverageFactor", "coverageDegreesOfFreedom", "expandedUncertainty"] },
  fitObservation: { required: ["estimate", "uncertainty", "degreesOfFreedom"] },
  fitStated: { required: ["estimate", "uncertainty"] },
  typeA: { required: ["count", "mean", "sampleVariance", "sampleStandardDeviation", "varianceOfMean", "standardUncertainty", "degreesOfFreedom"] },
  typeB: { required: ["variance", "standardUncertainty"], optional: ["halfWidth"] },
  coverageFactor: { required: ["coverageFactor", "coverageDegreesOfFreedom"] },
  quantile: { required: ["quantile"] },
  cdf: { required: ["cdf"] },
  welchSatterthwaite: { required: ["combinedVariance", "effectiveDegreesOfFreedom"] },
} as const satisfies Readonly<Record<string, { readonly required: readonly string[]; readonly optional?: readonly string[] }>>;

type Shape = { readonly required: readonly string[]; readonly optional?: readonly string[] };

/** An object with the members of `shape`, and nothing else. */
function shaped(value: unknown, path: Path, shape: Shape): Members {
  return object(value, path, shape.required, shape.optional ?? []);
}

/** As `shaped`, for a result: the operation's members and the provenance members. */
function result(value: unknown, path: Path, shape: Shape): Members {
  return object(value, path, [...shape.required, ...MEMBERS.provenance.required], shape.optional ?? []);
}

// ---------------------------------------------------------------- parameters, errors, diagnostics

function paramMatches(spec: ParamSpec, value: unknown, path: Path): void {
  if (spec === "text" || spec === "text?") text(value, path);
  else if (spec === "decimal" || spec === "decimal?") decimal(value, path);
  else if (spec === "list" || spec === "list?") texts(value, path);
  else if (spec === "boolean" || spec === "boolean?") flag(value, path);
  else {
    const found = text(value, path);
    if (!spec.oneOf.includes(found)) fail(path, `expected one of ${spec.oneOf.join(", ")}, found ${describe(found)}`);
  }
}

function isOptional(spec: ParamSpec): boolean {
  return typeof spec === "string" ? spec.endsWith("?") : spec.optional === true;
}

/** Checks `params` against a table entry of protocol.ts; throws at the first parameter that does not match. */
function checkParams(specs: Readonly<Record<string, ParamSpec>>, params: unknown, path: Path): true {
  const members = object(
    params,
    path,
    Object.keys(specs).filter((name) => !isOptional(specs[name] ?? "text")),
    Object.keys(specs).filter((name) => isOptional(specs[name] ?? "text")),
  );
  for (const [name, spec] of Object.entries(specs)) {
    if (Object.prototype.hasOwnProperty.call(members, name)) paramMatches(spec, members[name], child(path, name));
  }
  return true;
}

interface RawDetail {
  readonly code: string;
  readonly path: string;
  readonly params: unknown;
}

function isEngineErrorDetail(detail: RawDetail, at: Path): detail is EngineErrorDetail {
  if (!isErrorCode(detail.code)) fail(child(at, "code"), `not an error code of the protocol: ${describe(detail.code)}`);
  checkParams(ERROR_CODES[detail.code].params, detail.params, child(at, "params"));
  if (detail.code === "ERR_WORK_EXCEEDED" && isMembers(detail.params) && Object.prototype.hasOwnProperty.call(detail.params, "maximumTrials") && Object.prototype.hasOwnProperty.call(detail.params, "trials")) {
    fail(child(at, "params"), "ERR_WORK_EXCEEDED has maximumTrials (refused before the first draw) or trials (spent while running), never both");
  }
  return true;
}

interface RawDiagnostic {
  readonly code: string;
  readonly severity: string;
  readonly params: unknown;
}

function isDiagnostic(diagnostic: RawDiagnostic, at: Path): diagnostic is Diagnostic {
  if (!isDiagnosticCode(diagnostic.code)) fail(child(at, "code"), `not a diagnostic code of the protocol: ${describe(diagnostic.code)}`);
  const severity = DIAGNOSTIC_CODES[diagnostic.code].severity;
  if (diagnostic.severity !== severity) fail(child(at, "severity"), `${diagnostic.code} is a ${severity}, found ${describe(diagnostic.severity)}`);
  return checkParams(DIAGNOSTIC_CODES[diagnostic.code].params, diagnostic.params, child(at, "params"));
}

/** An error object `{ code, path, params, message }` of a refused request or a failed step. */
export function decodeErrorDetail(value: unknown, path: Path): StepError {
  const members = shaped(value, path, MEMBERS.error);
  const detail = { code: text(members.code, child(path, "code")), path: text(members.path, child(path, "path")), params: members.params };
  const message = text(members.message, child(path, "message"));
  if (!isEngineErrorDetail(detail, path)) fail(path, "not an error of the protocol");
  return { ...detail, message };
}

function decodeDiagnostic(value: unknown, path: Path): Diagnostic {
  const members = shaped(value, path, MEMBERS.diagnostic);
  const diagnostic = {
    code: text(members.code, child(path, "code")),
    severity: text(members.severity, child(path, "severity")),
    params: members.params,
  };
  if (!isDiagnostic(diagnostic, path)) fail(path, "not a diagnostic of the protocol");
  return diagnostic;
}

// ---------------------------------------------------------------- the envelope

/** A response line, read: a result's members (decoded per operation afterwards), or the error of a refused request. */
export type Envelope = { readonly ok: true; readonly result: Members; readonly at: Path } | { readonly ok: false; readonly error: StepError };

const RESULT: Path = child(undefined, "result");

export function decodeEnvelope(line: string): Envelope {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    fail(undefined, `not JSON: ${describe(line)}`);
  }
  if (!isMembers(parsed)) fail(undefined, `expected an object, found ${describe(parsed)}`);
  if (parsed.ok === true) {
    const envelope = shaped(parsed, undefined, MEMBERS.success);
    const members = envelope.result;
    if (!isMembers(members)) fail(RESULT, `expected an object, found ${describe(members)}`);
    return { ok: true, result: members, at: RESULT };
  }
  if (parsed.ok === false) {
    const envelope = shaped(parsed, undefined, MEMBERS.refusal);
    return { ok: false, error: decodeErrorDetail(envelope.error, child(undefined, "error")) };
  }
  return fail(child(undefined, "ok"), `expected true or false, found ${describe(parsed.ok)}`);
}

// ---------------------------------------------------------------- results

function provenance(members: Members, path: Path, module: ModuleRecord): Provenance {
  const build = shaped(members.build, child(path, "build"), MEMBERS.build);
  return {
    diagnostics: array(members.diagnostics, child(path, "diagnostics")).map((item, index) => decodeDiagnostic(item, child(child(path, "diagnostics"), index))),
    inputFingerprint: digest(members.inputFingerprint, child(path, "inputFingerprint")),
    resultFingerprint: digest(members.resultFingerprint, child(path, "resultFingerprint")),
    build: { engineVersion: text(build.engineVersion, child(child(path, "build"), "engineVersion")), moduleSha256: module.sha256, moduleVerified: module.verified },
  };
}

function isComplete<K extends string, V>(keys: readonly K[], partial: Partial<Record<K, V>>): partial is Record<K, V> {
  return keys.every((key) => partial[key] !== undefined);
}

const BOUNDARY_LIMIT_NAMES: readonly BoundaryLimit[] = Object.keys(BOUNDARY_LIMITS).filter(isBoundaryLimit);
const FORMULA_LIMIT_NAMES: readonly FormulaLimit[] = Object.keys(FORMULA_LIMITS).filter(isFormulaLimit);

function limitTable<K extends string>(names: readonly K[], value: unknown, path: Path): Record<K, DecimalText> {
  const members = object(value, path, names);
  const table: Partial<Record<K, DecimalText>> = {};
  for (const name of names) table[name] = decimal(members[name], child(path, name));
  if (!isComplete(names, table)) fail(path, "incomplete");
  return table;
}

export function decodeInfo(members: Members, path: Path): InfoResult {
  shaped(members, path, MEMBERS.info);
  const operations = array(members.operations, child(path, "operations")).map((item, index) => {
    const name = text(item, child(child(path, "operations"), index));
    if (!isOperation(name)) fail(child(child(path, "operations"), index), `not an operation this client knows: ${describe(name)}`);
    return name;
  });
  const formulaLimits = shaped(members.formulaLimits, child(path, "formulaLimits"), MEMBERS.infoFormulaLimits);
  return {
    contractVersion: text(members.contractVersion, child(path, "contractVersion")),
    engineVersion: text(members.engineVersion, child(path, "engineVersion")),
    operations,
    limits: limitTable(BOUNDARY_LIMIT_NAMES, members.limits, child(path, "limits")),
    formulaLimits: {
      default: limitTable(FORMULA_LIMIT_NAMES, formulaLimits.default, child(child(path, "formulaLimits"), "default")),
      ceiling: limitTable(FORMULA_LIMIT_NAMES, formulaLimits.ceiling, child(child(path, "formulaLimits"), "ceiling")),
    },
  };
}

const OPERATORS = ["+", "-", "*", "/", "^"] as const;

function isOperator(value: string): value is (typeof OPERATORS)[number] {
  return OPERATORS.some((operator) => operator === value);
}

function syntaxNode(value: unknown, path: Path): SyntaxNode {
  if (!isMembers(value)) fail(path, `expected an object, found ${describe(value)}`);
  const kind = text(value.kind, child(path, "kind"));
  switch (kind) {
    case "literal": {
      shaped(value, path, MEMBERS.literal);
      return { kind, value: decimal(value.value, child(path, "value")) };
    }
    case "variable": {
      shaped(value, path, MEMBERS.variable);
      return { kind, name: text(value.name, child(path, "name")) };
    }
    case "negate": {
      shaped(value, path, MEMBERS.negate);
      return { kind, operand: syntaxNode(value.operand, child(path, "operand")) };
    }
    case "binary": {
      shaped(value, path, MEMBERS.binary);
      const operator = text(value.operator, child(path, "operator"));
      if (!isOperator(operator)) fail(child(path, "operator"), `not an operator: ${describe(operator)}`);
      return { kind, operator, left: syntaxNode(value.left, child(path, "left")), right: syntaxNode(value.right, child(path, "right")) };
    }
    case "call": {
      shaped(value, path, MEMBERS.call);
      const argumentsPath = child(path, "arguments");
      return {
        kind,
        function: text(value.function, child(path, "function")),
        arguments: array(value.arguments, argumentsPath).map((item, index) => syntaxNode(item, child(argumentsPath, index))),
      };
    }
    default:
      return fail(child(path, "kind"), `not a node kind: ${describe(kind)}`);
  }
}

function decodeFormulaCheck(members: Members, path: Path, module: ModuleRecord, expect: ResponseExpectation): FormulaCheckResult | FormulaCheckResultWithoutTree {
  result(members, path, MEMBERS.formulaCheck);
  const common = {
    variables: texts(members.variables, child(path, "variables")),
    nodeCount: decimal(members.nodeCount, child(path, "nodeCount")),
    depth: decimal(members.depth, child(path, "depth")),
    normalForm: text(members.normalForm, child(path, "normalForm")),
  };
  const hasTree = Object.prototype.hasOwnProperty.call(members, "tree");
  if (!expect.tree) {
    if (hasTree) fail(child(path, "tree"), "present, though the request's options.tree is false");
    return { ...common, ...provenance(members, path, module) };
  }
  if (!hasTree) fail(child(path, "tree"), "missing");
  return { ...common, tree: syntaxNode(members.tree, child(path, "tree")), ...provenance(members, path, module) };
}

function decodeFormulaEvaluate(members: Members, path: Path, module: ModuleRecord): FormulaEvaluateResult {
  result(members, path, MEMBERS.formulaEvaluate);
  return { value: decimal(members.value, child(path, "value")), ...provenance(members, path, module) };
}

function stepOutcome(value: unknown, path: Path): StepOutcome {
  if (isMembers(value) && Object.prototype.hasOwnProperty.call(value, "error")) {
    const members = shaped(value, path, MEMBERS.stepError);
    return { name: text(members.name, child(path, "name")), error: decodeErrorDetail(members.error, child(path, "error")) };
  }
  const members = shaped(value, path, MEMBERS.stepValue);
  return { name: text(members.name, child(path, "name")), value: decimal(members.value, child(path, "value")) };
}

function decodeSteps(members: Members, path: Path, module: ModuleRecord): FormulaEvaluateStepsResult {
  result(members, path, MEMBERS.formulaEvaluateSteps);
  const stepsPath = child(path, "steps");
  return { steps: array(members.steps, stepsPath).map((item, index) => stepOutcome(item, child(stepsPath, index))), ...provenance(members, path, module) };
}

function metadataValue(value: unknown, path: Path): MetadataValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  return fail(path, `expected a metadata value (text, a boolean or null), found ${describe(value)}`);
}

/** A null-prototype record of the names the request gave: `__proto__`, `constructor` or `toString` is an entry like any other, and a name that is not one reads `undefined`, never an inherited function. */
function nullPrototypeRecord<T>(): Record<string, T> {
  const record: Record<string, T> = Object.create(null);
  return record;
}

function metadata(value: unknown, path: Path): Readonly<Record<string, MetadataValue>> {
  if (!isMembers(value)) fail(path, `expected an object, found ${describe(value)}`);
  const entries = nullPrototypeRecord<MetadataValue>();
  for (const name of Object.keys(value)) {
    Object.defineProperty(entries, name, { value: metadataValue(ownMember(value, name), child(path, name)), enumerable: true, writable: false, configurable: false });
  }
  return Object.freeze(entries);
}

function budgetEntry(value: unknown, path: Path): BudgetEntry {
  const members = shaped(value, path, MEMBERS.budget);
  const kind = text(members.kind, child(path, "kind"));
  if (!isUncertaintyKind(kind)) fail(child(path, "kind"), `not an uncertainty kind: ${describe(kind)}`);
  return {
    symbol: text(members.symbol, child(path, "symbol")),
    kind,
    estimate: decimal(members.estimate, child(path, "estimate")),
    variance: decimal(members.variance, child(path, "variance")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
    degreesOfFreedom: degreesOfFreedom(members.degreesOfFreedom, child(path, "degreesOfFreedom")),
    sensitivity: decimal(members.sensitivity, child(path, "sensitivity")),
    contribution: decimal(members.contribution, child(path, "contribution")),
    share: nullableDecimal(members.share, child(path, "share")),
    ...optional(members, "unit", path, text),
    ...optional(members, "source", path, text),
    ...optional(members, "certificateId", path, text),
    ...optional(members, "calibrationDate", path, text),
    ...optional(members, "notes", path, text),
    ...optional(members, "metadata", path, metadata),
  };
}

function secondOrder(value: unknown, path: Path): SecondOrderResult {
  const members = shaped(value, path, MEMBERS.secondOrder);
  return {
    estimateShift: decimal(members.estimateShift, child(path, "estimateShift")),
    variance: decimal(members.variance, child(path, "variance")),
    standardUncertainty: nullableDecimal(members.standardUncertainty, child(path, "standardUncertainty")),
    relativeIncrease: nullableDecimal(members.relativeIncrease, child(path, "relativeIncrease")),
  };
}

function interval(value: unknown, path: Path): MonteCarloInterval {
  const members = shaped(value, path, MEMBERS.interval);
  return { low: decimal(members.low, child(path, "low")), high: decimal(members.high, child(path, "high")) };
}

function validation(value: unknown, path: Path): MonteCarloValidation {
  const members = shaped(value, path, MEMBERS.validation);
  return {
    dLow: decimal(members.dLow, child(path, "dLow")),
    dHigh: decimal(members.dHigh, child(path, "dHigh")),
    delta: decimal(members.delta, child(path, "delta")),
    deltaBasis: oneOf(DELTA_BASES, members.deltaBasis, child(path, "deltaBasis")),
    standardErrorLow: decimal(members.standardErrorLow, child(path, "standardErrorLow")),
    standardErrorHigh: decimal(members.standardErrorHigh, child(path, "standardErrorHigh")),
    sideLow: oneOf(SIDES, members.sideLow, child(path, "sideLow")),
    sideHigh: oneOf(SIDES, members.sideHigh, child(path, "sideHigh")),
    stateLow: oneOf(STATES, members.stateLow, child(path, "stateLow")),
    stateHigh: oneOf(STATES, members.stateHigh, child(path, "stateHigh")),
    verdict: verdict(members.verdict, child(path, "verdict")),
  };
}

const DELTA_BASES = ["gum", "secondOrder", "monteCarlo"] as const satisfies readonly MonteCarloDeltaBasis[];
const SIDES = ["inside", "outside", "equal"] as const satisfies readonly MonteCarloSide[];
const STATES = ["within", "undecided", "beyond"] as const satisfies readonly MonteCarloEndpointState[];

/** One of a closed list of texts. */
function oneOf<T extends string>(names: readonly T[], value: unknown, path: Path): T {
  const found = text(value, path);
  const name = names.find((candidate) => candidate === found);
  if (name === undefined) fail(path, `not one of ${names.join(", ")}: ${describe(value)}`);
  return name;
}

const VERDICTS = ["validated", "notValidated", "inconclusive"] as const satisfies readonly MonteCarloVerdict[];

function isVerdict(value: string): value is MonteCarloVerdict {
  return VERDICTS.some((name) => name === value);
}

function verdict(value: unknown, path: Path): MonteCarloVerdict {
  const name = text(value, path);
  if (!isVerdict(name)) fail(path, `not a verdict: ${describe(value)}`);
  return name;
}

function monteCarlo(value: unknown, path: Path): MonteCarloResult {
  const members = shaped(value, path, MEMBERS.monteCarlo);
  return {
    trials: decimal(members.trials, child(path, "trials")),
    ...optional(members, "stabilized", path, flag),
    ...optional(members, "trialCap", path, decimal),
    ...optional(members, "tolerance", path, decimal),
    ...optional(members, "achievedTolerance", path, decimal),
    seed: decimal(members.seed, child(path, "seed")),
    work: decimal(members.work, child(path, "work")),
    workLimit: decimal(members.workLimit, child(path, "workLimit")),
    ...optional(members, "mean", path, decimal),
    ...optional(members, "standardDeviation", path, decimal),
    median: decimal(members.median, child(path, "median")),
    symmetricInterval: interval(members.symmetricInterval, child(path, "symmetricInterval")),
    shortestInterval: interval(members.shortestInterval, child(path, "shortestInterval")),
    ...optional(members, "skewness", path, decimal),
    ...optional(members, "excessKurtosis", path, decimal),
    ...optional(members, "againstGum", path, validation),
    ...optional(members, "againstSecondOrder", path, validation),
  };
}

function decodeModel(members: Members, path: Path, module: ModuleRecord): ModelResult {
  result(members, path, MEMBERS.model);
  const budgetPath = child(path, "budget");
  const decoded: ModelResult = {
    value: decimal(members.value, child(path, "value")),
    combinedVariance: decimal(members.combinedVariance, child(path, "combinedVariance")),
    combinedStandardUncertainty: decimal(members.combinedStandardUncertainty, child(path, "combinedStandardUncertainty")),
    effectiveDegreesOfFreedom: degreesOfFreedom(members.effectiveDegreesOfFreedom, child(path, "effectiveDegreesOfFreedom")),
    coverageFactor: decimal(members.coverageFactor, child(path, "coverageFactor")),
    ...optional(members, "coverageProbability", path, decimal),
    ...optional(members, "coverageDegreesOfFreedom", path, degreesOfFreedom),
    expandedUncertainty: decimal(members.expandedUncertainty, child(path, "expandedUncertainty")),
    budget: array(members.budget, budgetPath).map((item, index) => budgetEntry(item, child(budgetPath, index))),
    ...optional(members, "secondOrder", path, secondOrder),
    ...optional(members, "monteCarlo", path, monteCarlo),
    ...provenance(members, path, module),
  };
  if (decoded.monteCarlo !== undefined && decoded.diagnostics.some((diagnostic) => diagnostic.code === "DIAG_MONTE_CARLO_UNAVAILABLE")) {
    fail(child(path, "monteCarlo"), "present beside DIAG_MONTE_CARLO_UNAVAILABLE, which says no run is reported");
  }
  return decoded;
}

function measurand(value: unknown, path: Path): MeasurandResult {
  const members = shaped(value, path, MEMBERS.measurand);
  const budgetPath = child(path, "budget");
  const diagnosticsPath = child(path, "diagnostics");
  return {
    name: text(members.name, child(path, "name")),
    value: decimal(members.value, child(path, "value")),
    combinedVariance: decimal(members.combinedVariance, child(path, "combinedVariance")),
    combinedStandardUncertainty: decimal(members.combinedStandardUncertainty, child(path, "combinedStandardUncertainty")),
    effectiveDegreesOfFreedom: degreesOfFreedom(members.effectiveDegreesOfFreedom, child(path, "effectiveDegreesOfFreedom")),
    coverageFactor: decimal(members.coverageFactor, child(path, "coverageFactor")),
    ...optional(members, "coverageProbability", path, decimal),
    ...optional(members, "coverageDegreesOfFreedom", path, degreesOfFreedom),
    expandedUncertainty: decimal(members.expandedUncertainty, child(path, "expandedUncertainty")),
    budget: array(members.budget, budgetPath).map((item, index) => budgetEntry(item, child(budgetPath, index))),
    ...optional(members, "secondOrder", path, secondOrder),
    ...optional(members, "monteCarlo", path, monteCarlo),
    diagnostics: array(members.diagnostics, diagnosticsPath).map((item, index) => decodeDiagnostic(item, child(diagnosticsPath, index))),
    inputFingerprint: digest(members.inputFingerprint, child(path, "inputFingerprint")),
    resultFingerprint: digest(members.resultFingerprint, child(path, "resultFingerprint")),
  };
}

function jointMonteCarlo(order: number) {
  return (value: unknown, path: Path): JointMonteCarloResult => {
    const members = shaped(value, path, MEMBERS.jointMonteCarlo);
    return {
      trials: decimal(members.trials, child(path, "trials")),
      validTrials: decimal(members.validTrials, child(path, "validTrials")),
      seed: decimal(members.seed, child(path, "seed")),
      work: decimal(members.work, child(path, "work")),
      workLimit: decimal(members.workLimit, child(path, "workLimit")),
      covariance: matrix(members.covariance, child(path, "covariance"), order, nullableDecimal),
      covarianceStandardError: matrix(members.covarianceStandardError, child(path, "covarianceStandardError"), order, nullableDecimal),
    };
  };
}

/** A square matrix of the order of the measurands. */
function matrix<T>(value: unknown, path: Path, order: number, cell: (value: unknown, path: Path) => T): readonly (readonly T[])[] {
  const rows = array(value, path);
  if (rows.length !== order) fail(path, `expected ${order} rows, found ${rows.length}`);
  return rows.map((row, index) => {
    const rowPath = child(path, index);
    const cells = array(row, rowPath);
    if (cells.length !== order) fail(rowPath, `expected ${order} cells, found ${cells.length}`);
    return cells.map((item, column) => cell(item, child(rowPath, column)));
  });
}

function decodeJoint(members: Members, path: Path, module: ModuleRecord): JointResult {
  result(members, path, MEMBERS.joint);
  const measurandsPath = child(path, "measurands");
  const measurands = array(members.measurands, measurandsPath).map((item, index) => measurand(item, child(measurandsPath, index)));
  return {
    measurands,
    covariance: matrix(members.covariance, child(path, "covariance"), measurands.length, decimal),
    correlation: matrix(members.correlation, child(path, "correlation"), measurands.length, nullableDecimal),
    ...optional(members, "monteCarlo", path, jointMonteCarlo(measurands.length)),
    ...provenance(members, path, module),
  };
}

function decodeEstimate(members: Members, path: Path, module: ModuleRecord): EstimateResult {
  if (Object.prototype.hasOwnProperty.call(members, "unavailable")) {
    result(members, path, MEMBERS.estimateUnavailable);
    return { unavailable: oneOf(["precision", "overflow"] as const, members.unavailable, child(path, "unavailable")), ...provenance(members, path, module) };
  }
  result(members, path, MEMBERS.estimate);
  return {
    trialWork: decimal(members.trialWork, child(path, "trialWork")),
    trialWorkBound: decimal(members.trialWorkBound, child(path, "trialWorkBound")),
    trials: decimal(members.trials, child(path, "trials")),
    workLimit: decimal(members.workLimit, child(path, "workLimit")),
    maximumWork: decimal(members.maximumWork, child(path, "maximumWork")),
    ...provenance(members, path, module),
  };
}

function decodeDominantCoverageFactor(members: Members, path: Path, module: ModuleRecord): DominantCoverageFactorResult {
  result(members, path, MEMBERS.dominantCoverageFactor);
  return {
    convolutionCoverageFactor: decimal(members.convolutionCoverageFactor, child(path, "convolutionCoverageFactor")),
    distributionCoverageFactor: decimal(members.distributionCoverageFactor, child(path, "distributionCoverageFactor")),
    distributionFactorCoverage: decimal(members.distributionFactorCoverage, child(path, "distributionFactorCoverage")),
    ...provenance(members, path, module),
  };
}

function fitFitted(value: unknown, path: Path): FitFitted {
  const members = shaped(value, path, MEMBERS.fitFitted);
  return {
    value: decimal(members.value, child(path, "value")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
    residual: decimal(members.residual, child(path, "residual")),
    ...optional(members, "coverageFactor", path, decimal),
    ...optional(members, "coverageDegreesOfFreedom", path, degreesOfFreedom),
    ...optional(members, "expandedUncertainty", path, decimal),
  };
}

function fitParameter(value: unknown, path: Path): FitParameter {
  const members = shaped(value, path, MEMBERS.fitParameter);
  return {
    name: text(members.name, child(path, "name")),
    value: decimal(members.value, child(path, "value")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
  };
}

function fitPrediction(value: unknown, path: Path): FitPrediction {
  const regressors = isMembers(value) && Object.prototype.hasOwnProperty.call(value, "regressors");
  const members = shaped(value, path, regressors ? MEMBERS.fitPredictionRegressors : MEMBERS.fitPredictionX);
  const common = {
    value: decimal(members.value, child(path, "value")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
    ...optional(members, "coverageFactor", path, decimal),
    ...optional(members, "coverageDegreesOfFreedom", path, degreesOfFreedom),
    ...optional(members, "expandedUncertainty", path, decimal),
  };
  if (regressors) {
    const at = child(path, "regressors");
    return { regressors: array(members.regressors, at).map((item, index) => decimal(item, child(at, index))), ...common };
  }
  return { x: decimal(members.x, child(path, "x")), ...common };
}

function fitQuantity(value: unknown, path: Path): FitQuantity {
  const stated = isMembers(value) && !Object.prototype.hasOwnProperty.call(value, "degreesOfFreedom");
  const members = shaped(value, path, stated ? MEMBERS.fitStated : MEMBERS.fitObservation);
  const estimate = decimal(members.estimate, child(path, "estimate"));
  const at = child(path, "uncertainty");
  if (stated) {
    const source = object(members.uncertainty, at, ["kind", "sensitivities"]);
    if (source.kind !== "influences") fail(child(at, "kind"), `not influences: ${describe(source.kind)}`);
    const sensitivitiesPath = child(at, "sensitivities");
    const raw = dictionary(source.sensitivities, sensitivitiesPath);
    const sensitivities = nullPrototypeRecord<DecimalText>();
    for (const [name, item] of Object.entries(raw)) sensitivities[name] = decimal(item, child(sensitivitiesPath, name));
    return { estimate, uncertainty: { kind: "influences", sensitivities } };
  }
  const variance = isMembers(members.uncertainty) && Object.prototype.hasOwnProperty.call(members.uncertainty, "variance");
  const source = object(members.uncertainty, at, ["kind", variance ? "variance" : "standardUncertainty"]);
  if (source.kind !== "standard") fail(child(at, "kind"), `not standard: ${describe(source.kind)}`);
  const degrees = degreesOfFreedom(members.degreesOfFreedom, child(path, "degreesOfFreedom"));
  return variance
    ? { estimate, uncertainty: { kind: "standard", variance: decimal(source.variance, child(at, "variance")) }, degreesOfFreedom: degrees }
    : { estimate, uncertainty: { kind: "standard", standardUncertainty: decimal(source.standardUncertainty, child(at, "standardUncertainty")) }, degreesOfFreedom: degrees };
}

function decodeFit(members: Members, path: Path, module: ModuleRecord): FitResult {
  result(members, path, MEMBERS.fit);
  const parametersPath = child(path, "parameters");
  const parameters = array(members.parameters, parametersPath).map((item, index) => fitParameter(item, child(parametersPath, index)));
  const predictionsPath = child(path, "predictions");
  const quantities = (value: unknown, at: Path): Readonly<Record<string, FitQuantity>> => {
    const raw = dictionary(value, at);
    const out = nullPrototypeRecord<FitQuantity>();
    for (const [name, item] of Object.entries(raw)) out[name] = fitQuantity(item, child(at, name));
    return out;
  };
  return {
    parameters,
    covariance: matrix(members.covariance, child(path, "covariance"), parameters.length, decimal),
    correlation: matrix(members.correlation, child(path, "correlation"), parameters.length, nullableDecimal),
    degreesOfFreedom: degreesOfFreedom(members.degreesOfFreedom, child(path, "degreesOfFreedom")),
    residualDegreesOfFreedom: decimal(members.residualDegreesOfFreedom, child(path, "residualDegreesOfFreedom")),
    residualSumOfSquares: decimal(members.residualSumOfSquares, child(path, "residualSumOfSquares")),
    ...optional(members, "residualStandardDeviation", path, decimal),
    ...optional(members, "rSquared", path, decimal),
    predictions: array(members.predictions, predictionsPath).map((item, index) => fitPrediction(item, child(predictionsPath, index))),
    fitted: array(members.fitted, child(path, "fitted")).map((item, index) => fitFitted(item, child(child(path, "fitted"), index))),
    ...optional(members, "quantities", path, quantities),
    ...provenance(members, path, module),
  };
}

function decodeTypeA(members: Members, path: Path, module: ModuleRecord): TypeAResult {
  result(members, path, MEMBERS.typeA);
  return {
    count: decimal(members.count, child(path, "count")),
    mean: decimal(members.mean, child(path, "mean")),
    sampleVariance: decimal(members.sampleVariance, child(path, "sampleVariance")),
    sampleStandardDeviation: decimal(members.sampleStandardDeviation, child(path, "sampleStandardDeviation")),
    varianceOfMean: decimal(members.varianceOfMean, child(path, "varianceOfMean")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
    degreesOfFreedom: degreesOfFreedom(members.degreesOfFreedom, child(path, "degreesOfFreedom")),
    ...provenance(members, path, module),
  };
}

function decodeTypeB(members: Members, path: Path, module: ModuleRecord): TypeBResult {
  result(members, path, MEMBERS.typeB);
  return {
    ...optional(members, "halfWidth", path, decimal),
    variance: decimal(members.variance, child(path, "variance")),
    standardUncertainty: decimal(members.standardUncertainty, child(path, "standardUncertainty")),
    ...provenance(members, path, module),
  };
}

function decodeCoverageFactor(members: Members, path: Path, module: ModuleRecord): CoverageFactorResult {
  result(members, path, MEMBERS.coverageFactor);
  return {
    coverageFactor: decimal(members.coverageFactor, child(path, "coverageFactor")),
    coverageDegreesOfFreedom: degreesOfFreedom(members.coverageDegreesOfFreedom, child(path, "coverageDegreesOfFreedom")),
    ...provenance(members, path, module),
  };
}

function decodeQuantile(members: Members, path: Path, module: ModuleRecord): QuantileResult {
  result(members, path, MEMBERS.quantile);
  return { quantile: decimal(members.quantile, child(path, "quantile")), ...provenance(members, path, module) };
}

function decodeCdf(members: Members, path: Path, module: ModuleRecord): CdfResult {
  result(members, path, MEMBERS.cdf);
  return { cdf: decimal(members.cdf, child(path, "cdf")), ...provenance(members, path, module) };
}

function decodeWelchSatterthwaite(members: Members, path: Path, module: ModuleRecord): WelchSatterthwaiteResult {
  result(members, path, MEMBERS.welchSatterthwaite);
  return {
    combinedVariance: decimal(members.combinedVariance, child(path, "combinedVariance")),
    effectiveDegreesOfFreedom: degreesOfFreedom(members.effectiveDegreesOfFreedom, child(path, "effectiveDegreesOfFreedom")),
    ...provenance(members, path, module),
  };
}

type ResultDecoder<O extends Operation> = (members: Members, path: Path, module: ModuleRecord, expect: ResponseExpectation) => OperationTypes[O]["result"];

/** The decoder of each operation's result: one entry per row of PROTOCOL 5. */
export const RESULT_DECODERS: { readonly [O in Operation]: ResultDecoder<O> } = {
  info: (members, path) => decodeInfo(members, path),
  "formula.check": decodeFormulaCheck,
  "formula.evaluate": decodeFormulaEvaluate,
  "formula.evaluateSteps": decodeSteps,
  "model.evaluate": decodeModel,
  "model.evaluateJoint": decodeJoint,
  "model.estimate": decodeEstimate,
  "curve.fit": decodeFit,
  "uncertainty.typeA": decodeTypeA,
  "uncertainty.typeB": decodeTypeB,
  "statistics.coverageFactor": decodeCoverageFactor,
  "statistics.studentTQuantile": decodeQuantile,
  "statistics.studentTCdf": decodeCdf,
  "statistics.normalQuantile": decodeQuantile,
  "statistics.welchSatterthwaite": decodeWelchSatterthwaite,
  "statistics.dominantCoverageFactor": decodeDominantCoverageFactor,
};

/** The operations whose results the decoders know, for the test that keeps them and protocol.ts in step. */
export const DECODED_OPERATIONS: readonly Operation[] = Object.keys(OPERATIONS).filter(isOperation);

/** Decodes a result of a known operation (`decodeEnvelope` first); `expect` is what the request said its response holds (`writeRequest`). */
export function decodeResult<O extends Operation>(op: O, members: Members, path: Path, module: ModuleRecord, expect: ResponseExpectation = DEFAULT_EXPECTATION): OperationTypes[O]["result"] {
  const decoder: ResultDecoder<O> = RESULT_DECODERS[op];
  return decoder(members, path, module, expect);
}

/** A JSON value as `JSON.parse` gives it, for `engine.raw`, whose operation the client does not read. */
export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };
