/**
 * The reference dispatcher: one wire request in, one wire response out. The Rust
 * side implements the same mapping; this file is where it is written down.
 *
 * The mapping, beyond what the README says (every row is one call of the
 * reference, made exactly once, with the arguments decoded from TJSON and
 * spread in order, so a trailing argument that is not in `args` is not passed):
 *
 *   engine.*                 `engine` is the argument of createCalculationEngine(...); when the
 *                            key is absent the factory is called with no argument. A factory
 *                            that throws answers like any other call.
 *   engine.compileFormula    { metadata: compiled.metadata(), ast: compiled.ast }
 *   engine.evaluateFormula   the result of engine.evaluateFormula(...args), unchanged
 *   engine.evaluateMeasurementModel   likewise
 *   normalizeEngineOptions, typeAFromRepeatedObservations, typeBStandardUncertainty,
 *   assertSupportedTypeBDistribution, the twelve statistics functions, canonicalJson,
 *   fingerprintCanonical, fingerprintText, stableHash
 *                            the function of that name, called with ...args
 *   internal.validateNumericString [raw, limits]       validateNumericString(raw, limits)
 *   internal.numberInputText [x]                       numberInputText(x)
 *   internal.roundTripsThroughDouble [text]            roundTripsThroughDouble(text)
 *   internal.canonicalRoundTripNumber [x]              canonicalRoundTripNumber(x)
 *   internal.canonicalNumber [x, precision]            new NumberBackend(precision, 12).toCanonicalString(x)
 *   internal.elementary [name, x]                      numeric/elementary: exp | log | log1p | log10
 *   internal.decimal.parse [raw, parseOptions?]        DeterministicDecimal.parse(raw, "value", parseOptions)
 *   internal.decimal.fromNumber [x, parseOptions?]     DeterministicDecimal.from(x, "value", parseOptions)
 *   internal.decimal.op [name, a, b?]                  a (and b, except for powInteger and toCanonicalString)
 *                            is an exact value {n, d}, built with DeterministicDecimal.of(BigInt(n),
 *                            BigInt(d)): reduced, sign moved to the numerator, d = 0 refused, magnitude
 *                            checked, as for any value. powInteger takes b as a decimal-digit string,
 *                            optionally signed, read with BigInt. toCanonicalString takes b as the
 *                            precision (a JSON number), or none for the default. An exact result is
 *                            {n, d} in decimal digits; compare answers -1, 0 or 1; toNumber and
 *                            sqrtToNumber answer a number; toExactString and toCanonicalString text;
 *                            isInteger and isZero a boolean.
 *   internal.tokenizeFormula [expression, limits]      tokenizeFormula(expression, limits)
 *   internal.parseFormula [expression, limits]         parseFormula(expression, limits)
 *   internal.validateAst [ast, limits, options?]       validateAst(ast, limits, options) where
 *                            options.allowedVariables, an array of strings, becomes a Set
 *   internal.symbolicDerivative [ast, variable]        symbolicDerivative(ast, variable)
 *   internal.numericalDerivative [ast, variable, estimates, options]   numericalDerivative(...)
 *   internal.correlationMatrixDefect [matrix, tolerance]   correlationMatrixDefect(matrix, tolerance)
 *
 *   `limits` of tokenizeFormula, parseFormula and validateAst are used as given; when the argument
 *   is absent (or undefined) they are mergeFormulaLimits() of nothing, the defaults.
 *
 * The arithmetic work budget is the reference's own and nothing else: a public call that opens one
 * (evaluateFormula in decimal mode, evaluateMeasurementModel, typeAFromRepeatedObservations) is
 * charged inside it; compileFormula and every internal.* op run uncharged (no budget is active).
 *
 * The response:
 *   { ok: true, value }                              value is the TJSON of the result
 *   { ok: false, error: { code, message, details? } }   a CalculationEngineError; details TJSON, absent
 *                                                    when the error has none
 *   { ok: false, error: { name, message } }          anything else that was thrown, name being the
 *                                                    constructor's name: such a case is a defect of
 *                                                    the reference (the generators leave them out)
 *
 * A request that is not well formed (unknown op, args not an array, an exact value that is not
 * {n, d} in digits, a TJSON tag the decoder does not know) is a defect of the caller: dispatch
 * throws an InvalidRequestError instead of answering.
 */

import { isCalculationEngineError } from "../../src/errors/errors.js";
import { createCalculationEngine } from "../../src/engine/create.js";
import { normalizeEngineOptions } from "../../src/engine/options.js";
import {
  coverageFactorForProbability,
  erf,
  generalizedWelchSatterthwaiteDegreesOfFreedom,
  logGamma,
  mean,
  normalQuantile,
  regularizedIncompleteBeta,
  sampleStandardDeviation,
  standardUncertaintyOfMean,
  studentTCdf,
  studentTQuantile,
  welchSatterthwaiteDegreesOfFreedom,
} from "../../src/gum/statistics.js";
import { correlationMatrixDefect } from "../../src/gum/psd.js";
import { typeAFromRepeatedObservations } from "../../src/uncertainty/type-a.js";
import { assertSupportedTypeBDistribution, typeBStandardUncertainty } from "../../src/uncertainty/type-b.js";
import { canonicalJson } from "../../src/audit/canonical-json.js";
import { fingerprintCanonical, fingerprintText, stableHash } from "../../src/audit/fingerprint.js";
import { canonicalRoundTripNumber, NumberBackend } from "../../src/numeric/backend.js";
import { DeterministicDecimal } from "../../src/numeric/decimal.js";
import { exp, log, log10, log1p } from "../../src/numeric/elementary.js";
import { numberInputText, roundTripsThroughDouble, validateNumericString } from "../../src/numeric/validation.js";
import { mergeFormulaLimits } from "../../src/parser/options.js";
import { parseFormula } from "../../src/parser/parser.js";
import { tokenizeFormula } from "../../src/parser/tokenizer.js";
import { validateAst } from "../../src/parser/validate.js";
import { numericalDerivative, symbolicDerivative } from "../../src/formula/derivative.js";
import { decode, encode } from "./tjson.js";

export interface WireRequest {
  readonly op: string;
  readonly engine?: unknown;
  readonly args: readonly unknown[];
}

export type WireResponse =
  | { readonly ok: true; readonly value: unknown }
  | {
      readonly ok: false;
      readonly error: {
        readonly code?: string;
        readonly name?: string;
        readonly message: string;
        readonly details?: unknown;
      };
    };

export class InvalidRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRequestError";
  }
}

type Fn = (...args: never[]) => unknown;

function invoke(fn: Fn, args: readonly unknown[]): unknown {
  return fn(...(args as never[]));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const DIGITS = /^-?\d+$/u;

function exactFromWire(value: unknown, what: string): DeterministicDecimal {
  if (!isRecord(value) || typeof value.n !== "string" || typeof value.d !== "string" || !DIGITS.test(value.n) || !DIGITS.test(value.d)) {
    throw new InvalidRequestError(`${what} is not an exact value {n, d} in decimal digits`);
  }
  return DeterministicDecimal.of(BigInt(value.n), BigInt(value.d));
}

function exactToWire(value: DeterministicDecimal): { n: string; d: string } {
  return { n: value.numerator.toString(), d: value.denominator.toString() };
}

const ELEMENTARY: Readonly<Record<string, (x: number) => number>> = { exp, log, log1p, log10 };

function decimalOp(args: readonly unknown[]): unknown {
  const name = args[0];
  if (typeof name !== "string") throw new InvalidRequestError("internal.decimal.op: the name is a string");
  const a = exactFromWire(args[1], "internal.decimal.op: a");
  switch (name) {
    case "add":
      return exactToWire(a.add(exactFromWire(args[2], "b")));
    case "sub":
      return exactToWire(a.sub(exactFromWire(args[2], "b")));
    case "mul":
      return exactToWire(a.mul(exactFromWire(args[2], "b")));
    case "div":
      return exactToWire(a.div(exactFromWire(args[2], "b")));
    case "compare":
      return a.compare(exactFromWire(args[2], "b"));
    case "powInteger": {
      const exponent = args[2];
      if (typeof exponent !== "string" || !DIGITS.test(exponent)) {
        throw new InvalidRequestError("internal.decimal.op powInteger: b is an integer in decimal digits");
      }
      return exactToWire(a.powInteger(BigInt(exponent)));
    }
    case "toCanonicalString":
      return args[2] === undefined ? a.toCanonicalString() : a.toCanonicalString(args[2] as number);
    case "floor":
      return exactToWire(a.floor());
    case "ceil":
      return exactToWire(a.ceil());
    case "round":
      return exactToWire(a.round());
    case "abs":
      return exactToWire(a.abs());
    case "neg":
      return exactToWire(a.neg());
    case "toNumber":
      return a.toNumber();
    case "sqrtToNumber":
      return a.sqrtToNumber();
    case "toExactString":
      return a.toExactString();
    case "isInteger":
      return a.isInteger();
    case "isZero":
      return a.isZero();
    default:
      throw new InvalidRequestError(`internal.decimal.op: unknown name ${name}`);
  }
}

function limitsOrDefault(value: unknown): unknown {
  return value === undefined ? mergeFormulaLimits() : value;
}

function validateAstOp(args: readonly unknown[]): unknown {
  const options = args[2];
  const mapped =
    isRecord(options) && Array.isArray(options.allowedVariables)
      ? { allowedVariables: new Set<unknown>(options.allowedVariables) }
      : options;
  return invoke(validateAst as Fn, [args[0], limitsOrDefault(args[1]), mapped]);
}

function elementaryOp(args: readonly unknown[]): unknown {
  const name = args[0];
  const fn = typeof name === "string" && Object.prototype.hasOwnProperty.call(ELEMENTARY, name) ? ELEMENTARY[name] : undefined;
  if (fn === undefined) throw new InvalidRequestError(`internal.elementary: unknown function ${String(name)}`);
  return fn(args[1] as number);
}

type Handler = (args: readonly unknown[]) => unknown;

const PUBLIC_HANDLERS: Readonly<Record<string, Handler>> = {
  normalizeEngineOptions: (args) => invoke(normalizeEngineOptions as Fn, args),
  typeAFromRepeatedObservations: (args) => invoke(typeAFromRepeatedObservations as Fn, args),
  typeBStandardUncertainty: (args) => invoke(typeBStandardUncertainty as Fn, args),
  assertSupportedTypeBDistribution: (args) => invoke(assertSupportedTypeBDistribution as Fn, args),
  mean: (args) => invoke(mean as Fn, args),
  sampleStandardDeviation: (args) => invoke(sampleStandardDeviation as Fn, args),
  standardUncertaintyOfMean: (args) => invoke(standardUncertaintyOfMean as Fn, args),
  erf: (args) => invoke(erf as Fn, args),
  logGamma: (args) => invoke(logGamma as Fn, args),
  normalQuantile: (args) => invoke(normalQuantile as Fn, args),
  regularizedIncompleteBeta: (args) => invoke(regularizedIncompleteBeta as Fn, args),
  studentTCdf: (args) => invoke(studentTCdf as Fn, args),
  studentTQuantile: (args) => invoke(studentTQuantile as Fn, args),
  coverageFactorForProbability: (args) => invoke(coverageFactorForProbability as Fn, args),
  welchSatterthwaiteDegreesOfFreedom: (args) => invoke(welchSatterthwaiteDegreesOfFreedom as Fn, args),
  generalizedWelchSatterthwaiteDegreesOfFreedom: (args) => invoke(generalizedWelchSatterthwaiteDegreesOfFreedom as Fn, args),
  canonicalJson: (args) => invoke(canonicalJson as Fn, args),
  fingerprintCanonical: (args) => invoke(fingerprintCanonical as Fn, args),
  fingerprintText: (args) => invoke(fingerprintText as Fn, args),
  stableHash: (args) => invoke(stableHash as Fn, args),
};

const INTERNAL_HANDLERS: Readonly<Record<string, Handler>> = {
  "internal.validateNumericString": (args) => invoke(validateNumericString as Fn, args),
  "internal.numberInputText": (args) => invoke(numberInputText as Fn, args),
  "internal.roundTripsThroughDouble": (args) => invoke(roundTripsThroughDouble as Fn, args),
  "internal.canonicalRoundTripNumber": (args) => invoke(canonicalRoundTripNumber as Fn, args),
  "internal.canonicalNumber": (args) => new NumberBackend(args[1] as number, 12).toCanonicalString(args[0] as number),
  "internal.elementary": elementaryOp,
  "internal.decimal.parse": (args) => exactToWire(DeterministicDecimal.parse(args[0] as string, "value", args[1] as undefined)),
  "internal.decimal.fromNumber": (args) => exactToWire(DeterministicDecimal.from(args[0] as number, "value", args[1] as undefined)),
  "internal.decimal.op": decimalOp,
  "internal.tokenizeFormula": (args) => invoke(tokenizeFormula as Fn, [args[0], limitsOrDefault(args[1])]),
  "internal.parseFormula": (args) => invoke(parseFormula as Fn, [args[0], limitsOrDefault(args[1])]),
  "internal.validateAst": validateAstOp,
  "internal.symbolicDerivative": (args) => invoke(symbolicDerivative as Fn, args),
  "internal.numericalDerivative": (args) => invoke(numericalDerivative as Fn, args),
  "internal.correlationMatrixDefect": (args) => invoke(correlationMatrixDefect as Fn, args),
};

const ENGINE_HANDLERS: Readonly<Record<string, (engine: ReturnType<typeof createCalculationEngine>, args: readonly unknown[]) => unknown>> = {
  "engine.compileFormula": (engine, args) => {
    const compiled = invoke(engine.compileFormula.bind(engine) as Fn, args) as ReturnType<typeof engine.compileFormula>;
    return { metadata: compiled.metadata(), ast: compiled.ast };
  },
  "engine.evaluateFormula": (engine, args) => invoke(engine.evaluateFormula.bind(engine) as Fn, args),
  "engine.evaluateMeasurementModel": (engine, args) => invoke(engine.evaluateMeasurementModel.bind(engine) as Fn, args),
};

export const PUBLIC_OPS: readonly string[] = [...Object.keys(ENGINE_HANDLERS), ...Object.keys(PUBLIC_HANDLERS)];
export const INTERNAL_OPS: readonly string[] = Object.keys(INTERNAL_HANDLERS);

function has(table: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(table, key);
}

function constructorName(error: unknown): string {
  if (error instanceof Error) return error.constructor.name;
  return typeof error;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  try {
    return String(error);
  } catch {
    return "";
  }
}

function errorResponse(error: unknown): WireResponse {
  if (error instanceof InvalidRequestError) throw error;
  if (isCalculationEngineError(error)) {
    const base = { code: error.code as string, message: error.message };
    if (error.details === undefined) return { ok: false, error: base };
    try {
      return { ok: false, error: { ...base, details: encode(error.details) } };
    } catch (encodeError) {
      return { ok: false, error: { name: constructorName(encodeError), message: errorMessage(encodeError) } };
    }
  }
  return { ok: false, error: { name: constructorName(error), message: errorMessage(error) } };
}

export function dispatch(request: WireRequest): WireResponse {
  if (!isRecord(request) || typeof request.op !== "string" || !Array.isArray(request.args)) {
    throw new InvalidRequestError("a request is { op: string, engine?, args: array }");
  }
  const op = request.op;
  const isEngineOp = has(ENGINE_HANDLERS, op);
  if (!isEngineOp && !has(PUBLIC_HANDLERS, op) && !has(INTERNAL_HANDLERS, op)) throw new InvalidRequestError(`unknown op ${op}`);
  const args = request.args.map((arg) => decode(arg));
  const hasEngine = has(request, "engine");
  const engineArgument = hasEngine ? decode(request.engine) : undefined;
  let result: unknown;
  try {
    if (isEngineOp) {
      const engine = hasEngine ? createCalculationEngine(engineArgument as undefined) : createCalculationEngine();
      result = (ENGINE_HANDLERS[op] as (typeof ENGINE_HANDLERS)[string])(engine, args);
    } else if (has(PUBLIC_HANDLERS, op)) {
      result = (PUBLIC_HANDLERS[op] as Handler)(args);
    } else {
      result = (INTERNAL_HANDLERS[op] as Handler)(args);
    }
  } catch (error) {
    return errorResponse(error);
  }
  try {
    return { ok: true, value: encode(result) };
  } catch (error) {
    return { ok: false, error: { name: constructorName(error), message: errorMessage(error) } };
  }
}
