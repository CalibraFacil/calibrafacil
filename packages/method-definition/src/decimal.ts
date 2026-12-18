import {
  canonicalDecimalText,
  decimalTextFault,
  isDecimalText,
  type DecimalText,
} from "@calibra-facil/math-engine/client";

export type DecimalRefusalReason =
  | "not_a_number"
  | "not_finite"
  | "syntax"
  | "too_long"
  | "exponent";

export type DecimalReading =
  | { readonly ok: true; readonly text: DecimalText }
  | { readonly ok: false; readonly reason: DecimalRefusalReason };

export function readDecimal(value: unknown): DecimalReading {
  let written: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return { ok: false, reason: "not_finite" };
    written = String(value);
  } else if (typeof value === "string") {
    written = value;
  } else {
    return { ok: false, reason: "not_a_number" };
  }
  const fault = decimalTextFault(written);
  if (fault !== undefined) return { ok: false, reason: fault.reason };
  const canonical = canonicalDecimalText(written);
  if (canonical === undefined) return { ok: false, reason: "syntax" };
  return { ok: true, text: canonical };
}

export function decimalOf(value: unknown): DecimalText | null {
  const reading = readDecimal(value);
  return reading.ok ? reading.text : null;
}

type ExactDecimal = {
  readonly integer: bigint;
  readonly exponent: number;
};

const WRITTEN = /^(-?)(0|[1-9][0-9]*)(?:\.([0-9]+))?(?:[eE]([+-]?[0-9]+))?$/;

function exactDecimal(text: string): ExactDecimal | null {
  const match = WRITTEN.exec(text);
  if (!match) return null;
  const negative = match[1] === "-";
  const whole = match[2] ?? "0";
  const fraction = match[3] ?? "";
  const exponent = Number(match[4] ?? "0");
  const magnitude = BigInt(`${whole}${fraction}`);
  return {
    integer: negative ? -magnitude : magnitude,
    exponent: exponent - fraction.length,
  };
}

function scaled(value: ExactDecimal, exponent: number): bigint {
  return value.integer * 10n ** BigInt(value.exponent - exponent);
}

export function compareDecimals(left: string, right: string): -1 | 0 | 1 {
  const a = exactDecimal(left);
  const b = exactDecimal(right);
  if (a === null || b === null) {
    throw new RangeError(`not decimal text: ${a === null ? left : right}`);
  }
  const exponent = Math.min(a.exponent, b.exponent);
  const x = scaled(a, exponent);
  const y = scaled(b, exponent);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function isIntegerDecimal(text: string): boolean {
  const value = exactDecimal(text);
  if (value === null) return false;
  if (value.exponent >= 0 || value.integer === 0n) return true;
  return value.integer % 10n ** BigInt(-value.exponent) === 0n;
}

function roundHalfEven(integer: bigint, shift: number): bigint {
  if (shift <= 0) return integer * 10n ** BigInt(-shift);
  const divisor = 10n ** BigInt(shift);
  const negative = integer < 0n;
  const magnitude = negative ? -integer : integer;
  const quotient = magnitude / divisor;
  const remainder = magnitude % divisor;
  const twice = remainder * 2n;
  const rounded =
    twice > divisor || (twice === divisor && quotient % 2n === 1n)
      ? quotient + 1n
      : quotient;
  return negative ? -rounded : rounded;
}

export function roundsToWrittenFigure(
  actual: string,
  expected: string,
): boolean {
  const exact = exactDecimal(actual);
  const figure = exactDecimal(expected);
  if (exact === null || figure === null) return false;
  const rounded = roundHalfEven(
    exact.integer,
    figure.exponent - exact.exponent,
  );
  return rounded === figure.integer;
}

export function writtenFigureOf(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "string" && isDecimalText(value)) return value;
  return null;
}
