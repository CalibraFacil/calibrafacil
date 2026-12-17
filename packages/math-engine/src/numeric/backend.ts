import { ERROR_CODES } from "../errors/codes.js";
import { makeError } from "../errors/errors.js";
import { DeterministicDecimal } from "./decimal.js";
import { exp, log, log10 } from "./elementary.js";
import type { NumericBackend, NumericInput, NumericMode } from "./types.js";
import {
  assertFiniteResult,
  safeNumberFromInput,
  validateNumericInput,
} from "./validation.js";

// Exponent ceiling used only when re-parsing engine-computed doubles back into the
// decimal domain. Covers the full float64 magnitude range so computed results are
// never rejected by the user-facing maxExponentMagnitude limit (audit H2).
const INTERNAL_MAX_EXPONENT_MAGNITUDE = 400;

// Trailing zeros of a fractional part, and the point they leave behind.
function stripTrailingZeros(text: string): string {
  return text.includes(".") ? text.replace(/0+$/u, "").replace(/\.$/u, "") : text;
}

// The canonical form of a number text in exponent notation ("1.50e+21" is
// "1.5e21"), or null when the text has no exponent. The digits are edited as
// text. Up to 0.6.0 the coefficient was read back as a number and printed
// again: a coefficient between 1 and 10 does not sit where the value does
// among the doubles, so the digits printed were those of another number
// (3.1264249298176414e-8 became 3.126424929817641e-8, one double below: one
// value in five among those written with an exponent; review).
function canonicalExponentText(text: string): string | null {
  const exponentIndex = text.indexOf("e");
  if (exponentIndex < 0) return null;
  const coefficient = stripTrailingZeros(text.slice(0, exponentIndex));
  const exponent = Number(text.slice(exponentIndex + 1)).toString();
  return `${coefficient}e${exponent}`;
}

function canonicalNumber(value: number, precision = 16): string {
  const finite = assertFiniteResult(value, "number");
  if (Object.is(finite, -0)) return "0";
  const clampedPrecision = Math.max(1, Math.min(21, Math.trunc(precision)));
  const text = finite.toPrecision(clampedPrecision).toLowerCase();
  const withExponent = canonicalExponentText(text);
  if (withExponent !== null) return withExponent;
  const plain = stripTrailingZeros(text);
  return plain === "-0" ? "0" : plain;
}

// Shortest round-tripping canonical form of a double, used for audit fingerprints.
// Unlike canonicalNumber (which rounds to a display precision), this preserves the
// full identity of the value so that distinct doubles never canonicalize to the
// same string — e.g. 0.3 and 0.1 + 0.2 must produce different fingerprints (audit
// M1). Number.prototype.toString is the spec-defined shortest round-trip form, so
// this is deterministic and locale-independent across runtimes.
function canonicalRoundTripNumber(value: number): string {
  const finite = assertFiniteResult(value, "number");
  if (Object.is(finite, -0)) return "0";
  const text = finite.toString().toLowerCase();
  const withExponent = canonicalExponentText(text);
  if (withExponent !== null) return withExponent;
  const plain = stripTrailingZeros(text);
  return plain === "-0" ? "0" : plain;
}

function assertUnaryDomain(result: number, fn: string, input: number): number {
  if (!Number.isFinite(result)) {
    const code =
      fn === "exp" ? ERROR_CODES.NON_FINITE_RESULT : ERROR_CODES.DOMAIN_ERROR;
    throw makeError(code, `Function ${fn} produced a non-finite result.`, {
      function: fn,
      input,
    });
  }
  return assertFiniteResult(result, `${fn} result`);
}

export class NumberBackend implements NumericBackend<number> {
  readonly mode: NumericMode = "number";
  readonly decimalPrecision: number;
  readonly maxExponentMagnitude: number;
  readonly maxNumericInputLength: number;
  readonly maxSignificantDigits: number;

  constructor(
    decimalPrecision: number,
    maxExponentMagnitude: number,
    maxNumericInputLength = 512,
    maxSignificantDigits = 128,
  ) {
    this.decimalPrecision = decimalPrecision;
    this.maxExponentMagnitude = maxExponentMagnitude;
    this.maxNumericInputLength = maxNumericInputLength;
    this.maxSignificantDigits = maxSignificantDigits;
  }

  zero(): number {
    return 0;
  }
  one(): number {
    return 1;
  }
  fromInput(value: NumericInput, label = "value"): number {
    return safeNumberFromInput(value, {
      maxExponentMagnitude: this.maxExponentMagnitude,
      maxInputLength: this.maxNumericInputLength,
      maxSignificantDigits: this.maxSignificantDigits,
      label,
    });
  }
  fromNumberLiteral(literal: string): number {
    return this.fromInput(literal, "number literal");
  }
  fromNumber(value: number, label = "value"): number {
    return assertFiniteResult(value, label);
  }
  toNumber(value: number): number {
    return assertFiniteResult(value, "value");
  }
  toOutput(value: number): number {
    return this.toNumber(value);
  }
  toCanonicalString(value: number): string {
    return canonicalNumber(value, this.decimalPrecision);
  }
  toInputText(value: number): string {
    return canonicalRoundTripNumber(value);
  }
  isZero(value: number): boolean {
    return value === 0;
  }
  abs(value: number): number {
    return Math.abs(value);
  }
  neg(value: number): number {
    return this.fromNumber(-value);
  }
  add(a: number, b: number): number {
    return this.fromNumber(a + b, "sum");
  }
  sub(a: number, b: number): number {
    return this.fromNumber(a - b, "difference");
  }
  mul(a: number, b: number): number {
    return this.fromNumber(a * b, "product");
  }
  div(a: number, b: number): number {
    if (b === 0)
      throw makeError(
        ERROR_CODES.DIVISION_BY_ZERO,
        "Division by zero is not allowed.",
      );
    return this.fromNumber(a / b, "quotient");
  }
  pow(a: number, b: number): number {
    if (Math.abs(b) > this.maxExponentMagnitude) {
      throw makeError(
        ERROR_CODES.EXPONENT_TOO_LARGE,
        "Exponent magnitude exceeds the configured limit.",
        { exponent: b },
      );
    }
    // 0 to a negative power is a division by zero, in this mode as in the
    // decimal one (it used to surface here as a non-finite result).
    if (a === 0 && b < 0) {
      throw makeError(ERROR_CODES.DIVISION_BY_ZERO, "Division by zero.", { operation: "power", exponent: b });
    }
    return this.fromNumber(Math.pow(a, b), "power");
  }
  sqrt(a: number): number {
    return assertUnaryDomain(Math.sqrt(a), "sqrt", a);
  }
  sin(a: number): number {
    return assertUnaryDomain(Math.sin(a), "sin", a);
  }
  cos(a: number): number {
    return assertUnaryDomain(Math.cos(a), "cos", a);
  }
  tan(a: number): number {
    return assertUnaryDomain(Math.tan(a), "tan", a);
  }
  asin(a: number): number {
    return assertUnaryDomain(Math.asin(a), "asin", a);
  }
  acos(a: number): number {
    return assertUnaryDomain(Math.acos(a), "acos", a);
  }
  atan(a: number): number {
    return assertUnaryDomain(Math.atan(a), "atan", a);
  }
  log(a: number): number {
    return assertUnaryDomain(log(a), "log", a);
  }
  log10(a: number): number {
    return assertUnaryDomain(log10(a), "log10", a);
  }
  exp(a: number): number {
    return assertUnaryDomain(exp(a), "exp", a);
  }
  min(values: readonly number[]): number {
    if (values.length === 0)
      throw makeError(
        ERROR_CODES.INVALID_FUNCTION_ARITY,
        "min requires at least one argument.",
      );
    return this.fromNumber(Math.min(...values), "minimum");
  }
  max(values: readonly number[]): number {
    if (values.length === 0)
      throw makeError(
        ERROR_CODES.INVALID_FUNCTION_ARITY,
        "max requires at least one argument.",
      );
    return this.fromNumber(Math.max(...values), "maximum");
  }
  floor(a: number): number {
    return this.fromNumber(Math.floor(a), "floor");
  }
  ceil(a: number): number {
    return this.fromNumber(Math.ceil(a), "ceil");
  }
  round(a: number): number {
    return this.fromNumber(Math.round(a), "round");
  }
}

export class DecimalBackend implements NumericBackend<DeterministicDecimal> {
  readonly mode: NumericMode = "decimal";
  readonly decimalPrecision: number;
  readonly maxExponentMagnitude: number;
  readonly maxNumericInputLength: number;
  readonly maxSignificantDigits: number;

  constructor(
    decimalPrecision: number,
    maxExponentMagnitude: number,
    maxNumericInputLength = 512,
    maxSignificantDigits = 128,
  ) {
    this.decimalPrecision = decimalPrecision;
    this.maxExponentMagnitude = maxExponentMagnitude;
    this.maxNumericInputLength = maxNumericInputLength;
    this.maxSignificantDigits = maxSignificantDigits;
  }

  private parseOptions() {
    return {
      maxExponentMagnitude: this.maxExponentMagnitude,
      maxInputLength: this.maxNumericInputLength,
      maxSignificantDigits: this.maxSignificantDigits,
    };
  }

  private internalParseOptions() {
    return {
      // maxExponentMagnitude bounds USER-supplied literals and inputs, not values
      // the engine itself computes. Re-parsing a computed double (transcendental
      // results, non-integer powers, GUM outputs) must accept the full float64
      // exponent range, otherwise ordinary results throw EXPONENT_TOO_LARGE — e.g.
      // cos(π/2) ≈ 6.12e-17 or exp(50) ≈ 5.18e21 (audit H2). 400 covers the entire
      // representable double range (≈ 1e-324 … 1e308) with margin.
      maxExponentMagnitude: INTERNAL_MAX_EXPONENT_MAGNITUDE,
      maxInputLength: Math.max(this.maxNumericInputLength, 64),
      maxSignificantDigits: Math.max(
        this.maxSignificantDigits,
        this.decimalPrecision,
        21,
      ),
    };
  }

  zero(): DeterministicDecimal {
    return DeterministicDecimal.zero();
  }
  one(): DeterministicDecimal {
    return DeterministicDecimal.one();
  }
  fromInput(value: NumericInput, label = "value"): DeterministicDecimal {
    validateNumericInput(value, { ...this.parseOptions(), label });
    return DeterministicDecimal.from(value, label, this.parseOptions());
  }
  fromNumberLiteral(literal: string): DeterministicDecimal {
    return DeterministicDecimal.parse(
      literal,
      "number literal",
      this.parseOptions(),
    );
  }
  fromNumber(value: number, label = "value"): DeterministicDecimal {
    return DeterministicDecimal.fromNumberFunction(
      value,
      label,
      this.internalParseOptions(),
    );
  }
  toNumber(value: DeterministicDecimal): number {
    return value.toNumber();
  }
  toOutput(value: DeterministicDecimal): string {
    return value.toCanonicalString(this.decimalPrecision);
  }
  toCanonicalString(value: DeterministicDecimal): string {
    return value.toCanonicalString(this.decimalPrecision);
  }
  toInputText(value: DeterministicDecimal): string {
    return value.toExactString();
  }
  isZero(value: DeterministicDecimal): boolean {
    return value.isZero();
  }
  abs(value: DeterministicDecimal): DeterministicDecimal {
    return value.abs();
  }
  neg(value: DeterministicDecimal): DeterministicDecimal {
    return value.neg();
  }
  add(a: DeterministicDecimal, b: DeterministicDecimal): DeterministicDecimal {
    return a.add(b);
  }
  sub(a: DeterministicDecimal, b: DeterministicDecimal): DeterministicDecimal {
    return a.sub(b);
  }
  mul(a: DeterministicDecimal, b: DeterministicDecimal): DeterministicDecimal {
    return a.mul(b);
  }
  div(a: DeterministicDecimal, b: DeterministicDecimal): DeterministicDecimal {
    return a.div(b);
  }
  pow(a: DeterministicDecimal, b: DeterministicDecimal): DeterministicDecimal {
    const exponent = b.toNumber();
    if (Math.abs(exponent) > this.maxExponentMagnitude) {
      throw makeError(
        ERROR_CODES.EXPONENT_TOO_LARGE,
        "Exponent magnitude exceeds the configured limit.",
        { exponent },
      );
    }
    if (b.isInteger()) {
      return a.powInteger(b.numerator);
    }
    return DeterministicDecimal.fromNumberFunction(
      Math.pow(a.toNumber(), exponent),
      "power",
      this.internalParseOptions(),
    );
  }
  sqrt(a: DeterministicDecimal): DeterministicDecimal {
    // The root is taken on the exact value, not on its double: a non-zero value
    // below the double range narrowed to 0 and came back as sqrt = 0 (review).
    if (a.numerator < 0n) {
      throw makeError(ERROR_CODES.DOMAIN_ERROR, "Function sqrt produced a non-finite result.", {
        function: "sqrt",
        input: a.toCanonicalString(),
      });
    }
    return DeterministicDecimal.fromNumberFunction(
      a.sqrtToNumber(),
      "sqrt result",
      this.internalParseOptions(),
    );
  }
  sin(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("sin", a, Math.sin, this.internalParseOptions());
  }
  cos(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("cos", a, Math.cos, this.internalParseOptions());
  }
  tan(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("tan", a, Math.tan, this.internalParseOptions());
  }
  asin(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("asin", a, Math.asin, this.internalParseOptions());
  }
  acos(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("acos", a, Math.acos, this.internalParseOptions());
  }
  atan(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("atan", a, Math.atan, this.internalParseOptions());
  }
  log(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("log", a, log, this.internalParseOptions());
  }
  log10(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("log10", a, log10, this.internalParseOptions());
  }
  exp(a: DeterministicDecimal): DeterministicDecimal {
    return unaryDecimal("exp", a, exp, this.internalParseOptions());
  }
  min(values: readonly DeterministicDecimal[]): DeterministicDecimal {
    if (values.length === 0)
      throw makeError(
        ERROR_CODES.INVALID_FUNCTION_ARITY,
        "min requires at least one argument.",
      );
    return values.reduce((best, value) =>
      value.compare(best) < 0 ? value : best,
    );
  }
  max(values: readonly DeterministicDecimal[]): DeterministicDecimal {
    if (values.length === 0)
      throw makeError(
        ERROR_CODES.INVALID_FUNCTION_ARITY,
        "max requires at least one argument.",
      );
    return values.reduce((best, value) =>
      value.compare(best) > 0 ? value : best,
    );
  }
  floor(a: DeterministicDecimal): DeterministicDecimal {
    return a.floor();
  }
  ceil(a: DeterministicDecimal): DeterministicDecimal {
    return a.ceil();
  }
  round(a: DeterministicDecimal): DeterministicDecimal {
    return a.round();
  }
}

function unaryDecimal(
  fn: string,
  input: DeterministicDecimal,
  operation: (value: number) => number,
  options: {
    readonly maxExponentMagnitude: number;
    readonly maxInputLength: number;
    readonly maxSignificantDigits: number;
  },
): DeterministicDecimal {
  const numericInput = input.toNumber();
  const output = operation(numericInput);
  if (!Number.isFinite(output)) {
    const code =
      fn === "exp" ? ERROR_CODES.NON_FINITE_RESULT : ERROR_CODES.DOMAIN_ERROR;
    throw makeError(code, `Function ${fn} produced a non-finite result.`, {
      function: fn,
      input: input.toCanonicalString(),
    });
  }
  return DeterministicDecimal.fromNumberFunction(
    output,
    `${fn} result`,
    options,
  );
}

export { canonicalRoundTripNumber };
