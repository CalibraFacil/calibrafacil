/**
 * Equality of two wire values or responses, as the README defines it:
 * structural; object key order does not count and array order does; a number
 * equals a number with the same bits; a property written as undefined equals an
 * absent one. `libmEqual` is the looser comparison of the `"class": "libm"`
 * cases.
 */

import type { WireResponse } from "./dispatch.js";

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

const LIBM_ULPS = 4n;

function libmValueEqual(expected: unknown, actual: unknown): boolean {
  if (typeof expected === "number" || typeof actual === "number") {
    return typeof expected === "number" && typeof actual === "number" && ulpDistance(expected, actual) <= LIBM_ULPS;
  }
  if (typeof expected === "string" || typeof actual === "string") return typeof expected === typeof actual;
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || expected.length !== actual.length) return false;
    return expected.every((item, index) => libmValueEqual(item, actual[index]));
  }
  if (isObject(expected)) {
    if (!isObject(actual)) return false;
    const keysExpected = definedKeys(expected);
    const keysActual = definedKeys(actual);
    if (keysExpected.length !== keysActual.length) return false;
    if (typeof expected.$js === "string") return wireEqual(expected, actual);
    return keysExpected.every((key) => Object.prototype.hasOwnProperty.call(actual, key) && libmValueEqual(expected[key], actual[key]));
  }
  return Object.is(expected, actual);
}

export function libmEqual(expected: WireResponse, actual: WireResponse): boolean {
  if (expected.ok !== actual.ok) return false;
  if (!expected.ok && !actual.ok) {
    return expected.error.code === actual.error.code && expected.error.name === actual.error.name;
  }
  if (expected.ok && actual.ok) return libmValueEqual(expected.value, actual.value);
  return false;
}
