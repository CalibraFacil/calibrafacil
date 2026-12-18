// Decimal text: how every number crosses the boundary (PROTOCOL 1).
//
// A request carries a number as a JSON number or as a string of decimal text;
// the engine reads either as the digits written and never as a binary float.
// A JavaScript number is written as the shortest text that reads back as the
// same double (`String(0.1)` is `0.1`), which is the number the caller meant
// and the one the engine expects. A response carries every number as decimal
// text in the canonical form of SPEC 2.3. The client never turns that text into
// a JavaScript number: an application that wants one decides how to round.

import { clientError } from "./errors.ts";
import { BOUNDARY_LIMITS, MAX_LEADING_EXPONENT, MIN_LAST_DIGIT_EXPONENT } from "./protocol.ts";

declare const decimalTextBrand: unique symbol;

/**
 * A string in the number grammar of RFC 8259 (an optional `-`, digits with no leading zero, an optional fraction, an
 * optional exponent). Every number of a response is one, in the canonical form of SPEC 2.3 (`0.3`, `-12.5`, `20`,
 * `1E+40`, `1.5E-7`, `0`). Made by `toDecimalText`, `canonicalDecimalText`, `isDecimalText` and the response decoders.
 */
export type DecimalText = string & { readonly [decimalTextBrand]: true };

/** Degrees of freedom in a result: decimal text, or `Infinity`. */
export type DegreesOfFreedomText = DecimalText | "Infinity";

/**
 * A number where a request expects one: a finite JavaScript number (written as its shortest round-trip text), a
 * bigint (its digits), or a string of decimal text (sent as written and judged by the engine; `toDecimalText` judges
 * it the same way beforehand). Where degrees of freedom are expected, the string `"Infinity"` is also accepted.
 */
export type DecimalInput = number | bigint | string;

const GRAMMAR = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/;

/** Whether `text` is in the RFC 8259 number grammar (whatever its size). */
export function isDecimalText(text: string): text is DecimalText {
  return GRAMMAR.test(text);
}

interface Parsed {
  readonly negative: boolean;
  /** The significant digits, without leading or trailing zeros; empty for zero. */
  readonly digits: string;
  /** The exponent of the last of `digits`: the value is ±digits × 10^exponent. */
  readonly exponent: number;
}

/**
 * The longest text `canonicalDecimalText` and `isCanonicalDecimalText` read: far above any number a request may carry
 * (`numberTokenBytes`) or a response writes (34 digits and an exponent, or a literal's canonical text), and a bound on
 * the work of a caller's input. Longer text is not canonical decimal text.
 */
export const MAX_DECIMAL_TEXT_LENGTH = 4096;

function parse(text: string): Parsed | undefined {
  if (text.length > MAX_DECIMAL_TEXT_LENGTH) return undefined;
  const match = GRAMMAR.exec(text);
  if (match === null) return undefined;
  const whole = match[1] ?? "";
  const fraction = (match[2] ?? "").slice(1);
  const written = match[3] === undefined ? 0 : Number(match[3].slice(1));
  const all = whole + fraction;
  let first = 0;
  while (first < all.length && all.charCodeAt(first) === 0x30) first += 1;
  let end = all.length;
  while (end > first && all.charCodeAt(end - 1) === 0x30) end -= 1;
  const digits = all.slice(first, end);
  const exponent = written - fraction.length + (all.length - end);
  return { negative: text.startsWith("-"), digits, exponent: digits === "" ? 0 : exponent };
}

/** Why a string is not a number the engine accepts, with the reason and bound `ERR_INVALID_NUMBER` gives; `undefined` when it is one. */
export function decimalTextFault(text: string): { reason: "syntax" | "too_long" | "exponent"; maximum?: DecimalText; minimum?: DecimalText } | undefined {
  if (text.length > BOUNDARY_LIMITS.numberTokenBytes) return { reason: "too_long", maximum: integerText(BOUNDARY_LIMITS.numberTokenBytes) };
  const parsed = parse(text);
  if (parsed === undefined) return { reason: "syntax" };
  if (parsed.digits === "") return undefined;
  const leading = parsed.exponent + parsed.digits.length - 1;
  if (leading > MAX_LEADING_EXPONENT) return { reason: "exponent", maximum: integerText(MAX_LEADING_EXPONENT) };
  if (parsed.exponent < MIN_LAST_DIGIT_EXPONENT) return { reason: "exponent", minimum: integerText(MIN_LAST_DIGIT_EXPONENT) };
  return undefined;
}

function integerText(value: number): DecimalText {
  const text = String(value);
  if (!isDecimalText(text)) throw new RangeError(`${text} is not an integer`);
  return text;
}

/**
 * The decimal text of `value`, refused exactly as the engine would refuse it, before any call:
 *
 * - a finite number: its shortest round-trip text (`0.1` is `0.1`, `1e21` is `1e+21`, `-0` is `0`); `NaN` and the
 *   infinities are `CLIENT_NOT_FINITE`;
 * - a bigint: its digits;
 * - a string: itself, when it is in the RFC 8259 grammar, at most `numberTokenBytes` long, with its leading digit at
 *   most 10^4931 and its last non-zero digit at least 10^-4932 (PROTOCOL 1); otherwise `CLIENT_INVALID_DECIMAL` with
 *   the reason and bound (`maximum` or `minimum`) `ERR_INVALID_NUMBER` would give;
 * - anything else: `CLIENT_UNSUPPORTED_VALUE`.
 *
 * `path` names the field in errors (default: the empty path).
 */
export function toDecimalText(value: number | bigint | string, path = ""): DecimalText {
  let text: string;
  if (typeof value === "number") {
    if (Number.isNaN(value)) throw clientError("CLIENT_NOT_FINITE", path, { value: "NaN" });
    if (value === Number.POSITIVE_INFINITY) throw clientError("CLIENT_NOT_FINITE", path, { value: "Infinity" });
    if (value === Number.NEGATIVE_INFINITY) throw clientError("CLIENT_NOT_FINITE", path, { value: "-Infinity" });
    text = String(value);
  } else if (typeof value === "bigint") {
    text = value.toString();
  } else if (typeof value === "string") {
    text = value;
  } else {
    throw clientError("CLIENT_UNSUPPORTED_VALUE", path, { type: describeType(value) });
  }
  const fault = decimalTextFault(text);
  if (fault !== undefined) throw clientError("CLIENT_INVALID_DECIMAL", path, fault);
  if (!isDecimalText(text)) throw clientError("CLIENT_INVALID_DECIMAL", path, { reason: "syntax" });
  return text;
}

/**
 * The canonical text of the exact value of `text` (SPEC 2.3 without the rounding): `c × 10^e` with `c` not divisible
 * by ten, written by the General Decimal Arithmetic to-scientific-string, except that an integer of at most 34 digits
 * is written in full. `0.50`, `5e-1` and `.5`-free spellings of one half are all `0.5`; `1e2` and `100.0` are `100`.
 * It is how an input enters a fingerprint, and the form of every number of a response. `undefined` when `text` is not
 * in the grammar.
 */
export function canonicalDecimalText(text: string): DecimalText | undefined {
  const parsed = parse(text);
  if (parsed === undefined) return undefined;
  const { digits, exponent } = parsed;
  if (digits === "") return integerText(0);
  const sign = parsed.negative ? "-" : "";
  let body: string;
  const adjusted = exponent + digits.length - 1;
  if (exponent > 0 && digits.length + exponent <= 34) {
    body = digits + "0".repeat(exponent);
  } else if (exponent <= 0 && adjusted >= -6) {
    if (exponent === 0) body = digits;
    else if (digits.length > -exponent) body = `${digits.slice(0, digits.length + exponent)}.${digits.slice(digits.length + exponent)}`;
    else body = `0.${"0".repeat(-exponent - digits.length)}${digits}`;
  } else {
    const rest = digits.length > 1 ? `.${digits.slice(1)}` : "";
    body = `${digits[0] ?? ""}${rest}E${adjusted < 0 ? "-" : "+"}${Math.abs(adjusted)}`;
  }
  const result = sign + body;
  return isDecimalText(result) ? result : undefined;
}

/** Whether `text` is decimal text in the canonical form of SPEC 2.3, the form of every number of a response. */
export function isCanonicalDecimalText(text: string): text is DecimalText {
  return canonicalDecimalText(text) === text;
}

export function describeType(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (typeof value === "object") {
    const prototype: unknown = Object.getPrototypeOf(value);
    if (prototype === null || prototype === Object.prototype) return "object";
    const constructor = typeof prototype === "object" && prototype !== null ? Reflect.get(prototype, "constructor") : undefined;
    return typeof constructor === "function" && typeof constructor.name === "string" && constructor.name !== "" ? constructor.name : "object";
  }
  return typeof value;
}
