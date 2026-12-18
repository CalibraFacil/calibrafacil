export type ExactDecimal = {
  readonly negative: boolean;
  readonly coefficient: bigint;
  readonly exponent: number;
};

export type RoundingRule =
  | "half-even"
  | "half-away-from-zero"
  | "away-from-zero"
  | "toward-zero";

export const MAX_DECIMAL_TEXT_LENGTH = 4096;

export const MAX_DECIMAL_EXPONENT = 10_000;

const WRITTEN = /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

const STRICT = /^(-?)(0|[1-9]\d*)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

export const DECIMAL_ZERO: ExactDecimal = {
  negative: false,
  coefficient: 0n,
  exponent: 0,
};

export function exactDecimal(
  negative: boolean,
  coefficient: bigint,
  exponent: number,
): ExactDecimal {
  const magnitude = coefficient < 0n ? -coefficient : coefficient;
  const sign = coefficient < 0n ? !negative : negative;
  return {
    negative: magnitude !== 0n && sign,
    coefficient: magnitude,
    exponent,
  };
}

function fromMatch(
  sign: string,
  whole: string,
  fraction: string,
  exponentText: string,
): ExactDecimal | null {
  const written = Number(exponentText);
  if (!Number.isSafeInteger(written)) return null;
  const exponent = written - fraction.length;
  if (Math.abs(exponent) > MAX_DECIMAL_EXPONENT) return null;
  const digits = `${whole}${fraction}`;
  return exactDecimal(
    sign === "-",
    BigInt(digits === "" ? "0" : digits),
    exponent,
  );
}

export function parseDecimal(text: string): ExactDecimal | null {
  if (text.length > MAX_DECIMAL_TEXT_LENGTH) return null;
  const match = WRITTEN.exec(text.trim());
  if (!match) return null;
  return fromMatch(
    match[1] ?? "",
    match[2] ?? "",
    match[3] ?? match[4] ?? "",
    match[5] ?? "0",
  );
}

export function parseStrictDecimal(text: string): ExactDecimal | null {
  if (text.length > MAX_DECIMAL_TEXT_LENGTH) return null;
  const match = STRICT.exec(text);
  if (!match) return null;
  return fromMatch(
    match[1] ?? "",
    match[2] ?? "",
    match[3] ?? "",
    match[4] ?? "0",
  );
}

export function isStrictDecimalText(text: string): boolean {
  return text.length <= MAX_DECIMAL_TEXT_LENGTH && STRICT.test(text);
}

export function isExactDecimal(value: unknown): value is ExactDecimal {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "negative") === "boolean" &&
    typeof Reflect.get(value, "coefficient") === "bigint" &&
    Number.isSafeInteger(Reflect.get(value, "exponent"))
  );
}

export function toExactDecimal(value: unknown): ExactDecimal | null {
  if (typeof value === "string") return parseDecimal(value);
  if (isExactDecimal(value)) return value;
  if (typeof value === "number") {
    return Number.isFinite(value) ? parseDecimal(String(value)) : null;
  }
  if (typeof value === "bigint") return exactDecimal(false, value, 0);
  return null;
}

export function isDecimalValue(value: unknown): boolean {
  return toExactDecimal(value) !== null;
}

export function normalizedDecimal(value: ExactDecimal): ExactDecimal {
  if (value.coefficient === 0n) return DECIMAL_ZERO;
  let coefficient = value.coefficient;
  let exponent = value.exponent;
  while (coefficient % 10n === 0n) {
    coefficient /= 10n;
    exponent += 1;
  }
  return { negative: value.negative, coefficient, exponent };
}

export function isZeroDecimal(value: ExactDecimal): boolean {
  return value.coefficient === 0n;
}

export function signOfDecimal(value: ExactDecimal): -1 | 0 | 1 {
  if (value.coefficient === 0n) return 0;
  return value.negative ? -1 : 1;
}

function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

export function isIntegerDecimal(value: ExactDecimal): boolean {
  if (value.exponent >= 0 || value.coefficient === 0n) return true;
  return value.coefficient % pow10(-value.exponent) === 0n;
}

export function digitCountOf(coefficient: bigint): number {
  return coefficient === 0n ? 1 : coefficient.toString().length;
}

export function leadingDigitExponent(value: ExactDecimal): number {
  return digitCountOf(value.coefficient) - 1 + value.exponent;
}

export function fractionDigitsOf(value: ExactDecimal): number {
  return Math.max(0, -normalizedDecimal(value).exponent);
}

function signed(value: ExactDecimal): bigint {
  return value.negative ? -value.coefficient : value.coefficient;
}

function scaledTo(value: ExactDecimal, exponent: number): bigint {
  return signed(value) * pow10(value.exponent - exponent);
}

export function negateDecimal(value: ExactDecimal): ExactDecimal {
  return exactDecimal(!value.negative, value.coefficient, value.exponent);
}

export function absoluteDecimal(value: ExactDecimal): ExactDecimal {
  return { ...value, negative: false };
}

export function addDecimals(
  left: ExactDecimal,
  right: ExactDecimal,
): ExactDecimal {
  const exponent = Math.min(left.exponent, right.exponent);
  return exactDecimal(
    false,
    scaledTo(left, exponent) + scaledTo(right, exponent),
    exponent,
  );
}

export function subtractDecimals(
  left: ExactDecimal,
  right: ExactDecimal,
): ExactDecimal {
  return addDecimals(left, negateDecimal(right));
}

export function multiplyDecimals(
  left: ExactDecimal,
  right: ExactDecimal,
): ExactDecimal {
  return exactDecimal(
    left.negative !== right.negative,
    left.coefficient * right.coefficient,
    left.exponent + right.exponent,
  );
}

export function shiftDecimal(
  value: ExactDecimal,
  powerOfTen: number,
): ExactDecimal {
  return { ...value, exponent: value.exponent + powerOfTen };
}

export function compareDecimals(
  left: ExactDecimal,
  right: ExactDecimal,
): -1 | 0 | 1 {
  const leftSign = signOfDecimal(left);
  const rightSign = signOfDecimal(right);
  if (leftSign !== rightSign) return leftSign < rightSign ? -1 : 1;
  if (leftSign === 0) return 0;
  const leftLeading = leadingDigitExponent(left);
  const rightLeading = leadingDigitExponent(right);
  if (leftLeading !== rightLeading) {
    const larger = leftLeading > rightLeading ? 1 : -1;
    return leftSign > 0 ? larger : larger === 1 ? -1 : 1;
  }
  const exponent = Math.min(left.exponent, right.exponent);
  const a = scaledTo(left, exponent);
  const b = scaledTo(right, exponent);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sameDecimalValue(
  left: ExactDecimal,
  right: ExactDecimal,
): boolean {
  return compareDecimals(left, right) === 0;
}

function roundedQuotient(
  magnitude: bigint,
  divisor: bigint,
  rule: RoundingRule,
): bigint {
  const quotient = magnitude / divisor;
  const remainder = magnitude % divisor;
  if (remainder === 0n) return quotient;
  switch (rule) {
    case "toward-zero":
      return quotient;
    case "away-from-zero":
      return quotient + 1n;
    case "half-away-from-zero":
      return remainder * 2n >= divisor ? quotient + 1n : quotient;
    case "half-even": {
      const twice = remainder * 2n;
      if (twice > divisor) return quotient + 1n;
      if (twice < divisor) return quotient;
      return quotient % 2n === 1n ? quotient + 1n : quotient;
    }
  }
}

export function roundToExponent(
  value: ExactDecimal,
  exponent: number,
  rule: RoundingRule,
): ExactDecimal {
  if (value.exponent >= exponent) return value;
  const divisor = pow10(exponent - value.exponent);
  return exactDecimal(
    value.negative,
    roundedQuotient(value.coefficient, divisor, rule),
    exponent,
  );
}

export function roundToFractionDigits(
  value: ExactDecimal,
  fractionDigits: number,
  rule: RoundingRule,
): ExactDecimal {
  return roundToExponent(value, -fractionDigits, rule);
}

export function roundToSignificantDigits(
  value: ExactDecimal,
  significantDigits: number,
  rule: RoundingRule,
): ExactDecimal {
  if (value.coefficient === 0n) return value;
  const exponent = leadingDigitExponent(value) - (significantDigits - 1);
  const rounded = roundToExponent(value, exponent, rule);
  if (rounded.exponent !== exponent) return rounded;
  return digitCountOf(rounded.coefficient) > significantDigits
    ? {
        ...rounded,
        coefficient: rounded.coefficient / 10n,
        exponent: rounded.exponent + 1,
      }
    : rounded;
}

export function truncateToInteger(value: ExactDecimal): bigint {
  const whole =
    value.exponent >= 0
      ? value.coefficient * pow10(value.exponent)
      : value.coefficient / pow10(-value.exponent);
  return value.negative ? -whole : whole;
}

function digitsAtExponent(value: ExactDecimal, exponent: number): string {
  return value.exponent >= exponent
    ? (value.coefficient * pow10(value.exponent - exponent)).toString()
    : (value.coefficient / pow10(exponent - value.exponent)).toString();
}

function writePlain(value: ExactDecimal, places: number): string {
  const digits = digitsAtExponent(value, -places).padStart(places + 1, "0");
  const whole = digits.slice(0, digits.length - places);
  const fraction = digits.slice(digits.length - places);
  const body = places > 0 ? `${whole}.${fraction}` : whole;
  return value.negative && /[1-9]/.test(digits) ? `-${body}` : body;
}

export function plainDecimalText(value: ExactDecimal): string {
  return writePlain(value, Math.max(0, -value.exponent));
}

export function fixedDecimalText(
  value: ExactDecimal,
  fractionDigits: number,
  rule: RoundingRule,
): string {
  return writePlain(
    roundToFractionDigits(value, fractionDigits, rule),
    fractionDigits,
  );
}

export function canonicalDecimalText(value: ExactDecimal): string {
  const { coefficient, exponent } = normalizedDecimal(value);
  if (coefficient === 0n) return "0";
  const digits = coefficient.toString();
  const sign = value.negative ? "-" : "";
  const adjusted = exponent + digits.length - 1;
  if (exponent > 0 && digits.length + exponent <= 34) {
    return `${sign}${digits}${"0".repeat(exponent)}`;
  }
  if (exponent <= 0 && adjusted >= -6) {
    if (exponent === 0) return `${sign}${digits}`;
    if (digits.length > -exponent) {
      const point = digits.length + exponent;
      return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
    }
    return `${sign}0.${"0".repeat(-exponent - digits.length)}${digits}`;
  }
  const rest = digits.length > 1 ? `.${digits.slice(1)}` : "";
  return `${sign}${digits.slice(0, 1)}${rest}E${adjusted < 0 ? "-" : "+"}${Math.abs(adjusted)}`;
}

export function canonicalTextOf(value: unknown): string | null {
  const exact = toExactDecimal(value);
  return exact === null ? null : canonicalDecimalText(exact);
}

export function compareDecimalText(left: string, right: string): -1 | 0 | 1 {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  if (a === null || b === null) {
    throw new RangeError(`not decimal text: ${a === null ? left : right}`);
  }
  return compareDecimals(a, b);
}

export function isIntegerDecimalText(text: string): boolean {
  const value = parseDecimal(text);
  return value !== null && isIntegerDecimal(value);
}

export function roundsToWrittenFigure(
  actual: string,
  written: string,
): boolean {
  const exact = parseDecimal(actual);
  const figure = parseDecimal(written);
  if (exact === null || figure === null) return false;
  const rounded = roundToExponent(exact, figure.exponent, "half-even");
  return compareDecimals(rounded, figure) === 0;
}
