/**
 * Wire constants and number helpers shared by the area generators.
 */

import { encode } from "../tjson.js";
import type { Rng } from "../rng.js";

export const UNDEF = { $js: "undefined" } as const;
export const NAN = { $js: "NaN" } as const;
export const INF = { $js: "Infinity" } as const;
export const NINF = { $js: "-Infinity" } as const;
export const NEG_ZERO = { $js: "-0" } as const;
export const SYMBOL = { $js: "symbol" } as const;
export const FUNCTION = { $js: "function" } as const;
export const HOLE = { $js: "hole" } as const;
export const ACCESSOR = { $js: "accessor" } as const;
/** A JSON object as the wire writes it: the `$js` key, which the tags use, forces the record form. */
export function wireObject(entries: Record<string, unknown>): unknown {
  if (!Object.prototype.hasOwnProperty.call(entries, "$js")) return entries;
  return { $js: "record", entries: Object.keys(entries).map((key) => [key, entries[key]]) };
}
export const bigint = (text: string): unknown => ({ $js: "bigint", text });
export const tagged = (tag: string): unknown => ({ $js: "object", tag });

/** A JavaScript number as it goes on the wire. */
export function wireNumber(value: number): unknown {
  return encode(value);
}

const WORDS = new DataView(new ArrayBuffer(8));

export function fromWords(high: number, low: number): number {
  WORDS.setUint32(0, high >>> 0);
  WORDS.setUint32(4, low >>> 0);
  return WORDS.getFloat64(0);
}

export function bitsOf(value: number): bigint {
  WORDS.setFloat64(0, value);
  return WORDS.getBigUint64(0);
}

export function fromBits(bits: bigint): number {
  WORDS.setBigUint64(0, BigInt.asUintN(64, bits));
  return WORDS.getFloat64(0);
}

/** The double `steps` units in the last place away from `value` (towards +Infinity when positive), staying finite. */
export function ulpsFrom(value: number, steps: number): number {
  if (!Number.isFinite(value)) return value;
  let bits = bitsOf(value);
  const negative = (bits >> 63n) === 1n;
  const magnitude = bits & 0x7fffffffffffffffn;
  let next = negative ? magnitude - BigInt(steps) : magnitude + BigInt(steps);
  if (next < 0n) next = -next;
  if (next >= 0x7ff0000000000000n) next = 0x7fefffffffffffffn;
  bits = (negative ? 1n << 63n : 0n) | next;
  return fromBits(bits);
}

/** Exactly the rational value of a finite double, in lowest terms. */
export function exactOfDouble(value: number): { n: bigint; d: bigint } {
  if (value === 0) return { n: 0n, d: 1n };
  const bits = bitsOf(value);
  const negative = (bits >> 63n) === 1n;
  const exponentField = Number((bits >> 52n) & 0x7ffn);
  const fraction = bits & 0xfffffffffffffn;
  let mantissa = exponentField === 0 ? fraction : fraction | (1n << 52n);
  let exponent = (exponentField === 0 ? 1 : exponentField) - 1075;
  while ((mantissa & 1n) === 0n && exponent < 0) {
    mantissa >>= 1n;
    exponent += 1;
  }
  const n = negative ? -mantissa : mantissa;
  return exponent >= 0 ? { n: n * 2n ** BigInt(exponent), d: 1n } : { n, d: 2n ** BigInt(-exponent) };
}

export function exactWire(value: { n: bigint; d: bigint }): { n: string; d: string } {
  return { n: value.n.toString(), d: value.d.toString() };
}

export function bigAbs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

export function bitLength(value: bigint): number {
  const magnitude = bigAbs(value);
  return magnitude === 0n ? 0 : magnitude.toString(2).length;
}

export function gcd(a: bigint, b: bigint): bigint {
  let x = bigAbs(a);
  let y = bigAbs(b);
  while (y !== 0n) {
    [x, y] = [y, x % y];
  }
  return x === 0n ? 1n : x;
}

export function reduced(n: bigint, d: bigint): { n: bigint; d: bigint } {
  const sign = d < 0n ? -1n : 1n;
  const divisor = gcd(n, d);
  return { n: (n * sign) / divisor, d: (d * sign) / divisor };
}

export function digits(rng: Rng, count: number, leadingNonZero = true): string {
  let out = "";
  for (let index = 0; index < count; index += 1) {
    out += String(index === 0 && leadingNonZero ? rng.int(1, 9) : rng.int(0, 9));
  }
  return out;
}

/** A decimal text of a random shape: sign, integer part, fraction, exponent. */
export function randomDecimalText(
  rng: Rng,
  options: { integerDigits?: number; fractionDigits?: number; exponent?: boolean; signs?: boolean } = {},
): string {
  const integerDigits = options.integerDigits ?? rng.weighted([[1, 3], [2, 3], [3, 2], [5, 1], [0, 1]]);
  const fractionDigits = options.fractionDigits ?? rng.weighted([[0, 3], [1, 2], [2, 3], [4, 2], [8, 1], [17, 1]]);
  let text = "";
  if (options.signs !== false) text += rng.weighted([["", 6], ["-", 3], ["+", 1]]);
  const integerPart = integerDigits === 0 ? "" : digits(rng, integerDigits, integerDigits > 1 && rng.chance(0.9));
  text += integerPart;
  if (fractionDigits > 0 || (integerPart === "" && rng.chance(0.5))) {
    const fraction = fractionDigits > 0 ? digits(rng, fractionDigits, false) : "";
    if (integerPart === "" && fraction === "") text += "0";
    text += `.${fraction}`;
  } else if (integerPart === "") {
    text += "0";
  }
  if (options.exponent === true || (options.exponent === undefined && rng.chance(0.2))) {
    text += `${rng.pick(["e", "E"])}${rng.weighted([["", 5], ["-", 3], ["+", 2]])}${rng.int(0, rng.pick([2, 3, 12]))}`;
  }
  return text;
}

/** The text of a double the way a human might write it: shortest digits, positional or exponent notation. */
export function doubleText(value: number): string {
  return String(value);
}

export function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

export function repeat(text: string, count: number): string {
  return text.repeat(count);
}

export function unique<T>(items: readonly T[]): T[] {
  return [...new Set(items)];
}
