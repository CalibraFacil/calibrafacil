/**
 * Equality of two wire values or responses, as the README defines it:
 * structural; object key order does not count and array order does; a number
 * equals a number with the same bits; a property written as undefined equals an
 * absent one. `libmEqual` and `libmDiffEqual` are the looser comparisons of the
 * `"class": "libm"` and `"class": "libm-diff"` cases: `ok` and the error code
 * always agree, the numbers (and the texts that are decimal numbers) are within a
 * tolerance, the other texts are not compared.
 */

import type { WireResponse } from "./dispatch.js";
import type { CaseClass } from "./libm.js";

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUndefinedTag(value: unknown): boolean {
  if (!isObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && value.$js === "undefined";
}

function definedKeys(value: Record<string, unknown>): string[] {
  return Object.keys(value).filter((key) => !isUndefinedTag(value[key]));
}

export function wireEqual(a: unknown, b: unknown): boolean {
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let index = 0; index < a.length; index += 1) if (!wireEqual(a[index], b[index])) return false;
    return true;
  }
  if (isObject(a)) {
    if (!isObject(b)) return false;
    const keysA = definedKeys(a);
    const keysB = definedKeys(b);
    if (keysA.length !== keysB.length) return false;
    for (const key of keysA) {
      if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
      if (!wireEqual(a[key], b[key])) return false;
    }
    return true;
  }
  return Object.is(a, b);
}

export function responseEqual(a: WireResponse, b: WireResponse): boolean {
  return wireEqual(a, b);
}

const BITS = new DataView(new ArrayBuffer(8));

function orderedBits(x: number): bigint {
  BITS.setFloat64(0, x);
  const raw = BITS.getBigInt64(0);
  return raw < 0n ? -(raw & 0x7fffffffffffffffn) : raw;
}

export function ulpDistance(a: number, b: number): bigint {
  if (Number.isNaN(a) || Number.isNaN(b)) return Number.isNaN(a) && Number.isNaN(b) ? 0n : BigInt(Number.MAX_SAFE_INTEGER);
  const d = orderedBits(a) - orderedBits(b);
  return d < 0n ? -d : d;
}

export const LIBM_ULPS = 4n;
export const LIBM_DIFF_RELATIVE = 1e-6;

const DECIMAL_TEXT = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u;

export function isDecimalText(text: string): boolean {
  return DECIMAL_TEXT.test(text);
}

export type Closeness = (expected: number, actual: number) => boolean;

export function withinUlps(expected: number, actual: number): boolean {
  return ulpDistance(expected, actual) <= LIBM_ULPS;
}

export function relativelyClose(expected: number, actual: number): boolean {
  if (withinUlps(expected, actual)) return true;
  if (!Number.isFinite(expected) || !Number.isFinite(actual)) return false;
  return Math.abs(expected - actual) <= LIBM_DIFF_RELATIVE * Math.max(Math.abs(expected), Math.abs(actual));
}

function textsEqual(expected: string, actual: string, close: Closeness): boolean {
  const expectedIsNumber = isDecimalText(expected);
  const actualIsNumber = isDecimalText(actual);
  if (expectedIsNumber && actualIsNumber) return close(Number(expected), Number(actual));
  return expectedIsNumber === actualIsNumber;
}

function toleratedValueEqual(expected: unknown, actual: unknown, close: Closeness): boolean {
  if (typeof expected === "number" || typeof actual === "number") {
    return typeof expected === "number" && typeof actual === "number" && close(expected, actual);
  }
  if (typeof expected === "string" || typeof actual === "string") {
    return typeof expected === "string" && typeof actual === "string" && textsEqual(expected, actual, close);
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || expected.length !== actual.length) return false;
    return expected.every((item, index) => toleratedValueEqual(item, actual[index], close));
  }
  if (isObject(expected)) {
    if (!isObject(actual)) return false;
    const keysExpected = definedKeys(expected);
    const keysActual = definedKeys(actual);
    if (keysExpected.length !== keysActual.length) return false;
    if (typeof expected.$js === "string") return wireEqual(expected, actual);
    return keysExpected.every((key) => Object.prototype.hasOwnProperty.call(actual, key) && toleratedValueEqual(expected[key], actual[key], close));
  }
  return Object.is(expected, actual);
}

function toleratedEqual(expected: WireResponse, actual: WireResponse, close: Closeness): boolean {
  if (expected.ok !== actual.ok) return false;
  if (!expected.ok && !actual.ok) {
    return expected.error.code === actual.error.code && expected.error.name === actual.error.name;
  }
  if (expected.ok && actual.ok) return toleratedValueEqual(expected.value, actual.value, close);
  return false;
}

/** `"class": "libm"`: every number (and decimal text) within 4 units in the last place. */
export function libmEqual(expected: WireResponse, actual: WireResponse): boolean {
  return toleratedEqual(expected, actual, withinUlps);
}

/** `"class": "libm-diff"`: every number (and decimal text) within 4 units in the last place or a relative 1e-6. */
export function libmDiffEqual(expected: WireResponse, actual: WireResponse): boolean {
  return toleratedEqual(expected, actual, relativelyClose);
}

export function classEqual(caseClass: CaseClass, expected: WireResponse, actual: WireResponse): boolean {
  return caseClass === "libm" ? libmEqual(expected, actual) : libmDiffEqual(expected, actual);
}

export interface Deviation {
  maxUlps: bigint;
  maxRelative: number;
}

function relativeDistance(expected: number, actual: number): number {
  if (Object.is(expected, actual)) return 0;
  if (!Number.isFinite(expected) || !Number.isFinite(actual)) return Number.POSITIVE_INFINITY;
  return Math.abs(expected - actual) / Math.max(Math.abs(expected), Math.abs(actual));
}

function noteNumbers(expected: number, actual: number, into: Deviation): void {
  const ulps = ulpDistance(expected, actual);
  if (ulps > into.maxUlps) into.maxUlps = ulps;
  const relative = relativeDistance(expected, actual);
  if (relative > into.maxRelative) into.maxRelative = relative;
}

function measure(expected: unknown, actual: unknown, into: Deviation): void {
  if (typeof expected === "number" && typeof actual === "number") {
    noteNumbers(expected, actual, into);
  } else if (typeof expected === "string" && typeof actual === "string") {
    if (isDecimalText(expected) && isDecimalText(actual)) noteNumbers(Number(expected), Number(actual), into);
  } else if (Array.isArray(expected) && Array.isArray(actual)) {
    for (let index = 0; index < Math.min(expected.length, actual.length); index += 1) measure(expected[index], actual[index], into);
  } else if (isObject(expected) && isObject(actual)) {
    for (const key of definedKeys(expected)) if (Object.prototype.hasOwnProperty.call(actual, key)) measure(expected[key], actual[key], into);
  }
}

/** The largest distance between two corresponding numbers (and decimal texts) of two responses, in units in the last place and relative. */
export function numericDeviation(expected: WireResponse, actual: WireResponse): Deviation {
  const deviation: Deviation = { maxUlps: 0n, maxRelative: 0 };
  if (expected.ok && actual.ok) measure(expected.value, actual.value, deviation);
  return deviation;
}
