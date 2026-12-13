/**
 * The one reader for a number a person types or pastes into the UI, in the
 * active UI language. It decides which character is the decimal separator;
 * what it is not sure of it refuses, never guesses (a misread reading is worse
 * than a refusal).
 *
 * - **A decimal-comma locale (pt-BR)** reads exactly as the app always has:
 *   without grouping, {@link parseMeasurementInput} (one comma or one point is
 *   the decimal, "1,5" and "1.5" are 1.5); with grouping,
 *   {@link parsePtBrMeasurement} ("1.000,0011"; "1.000" refused as ambiguous).
 * - **A decimal-point locale (en)**: the point is the decimal separator.
 *   - Without grouping: an optional sign, digits with one point, an optional
 *     exponent ("1.5", "-.5", "1.5e-3"). Any comma is refused (`separator`):
 *     "1,5" could be 1.5 or 15.
 *   - With grouping: commas in groups of exactly three digits after a one to
 *     three digit lead not starting with 0, then the point ("1,234.5",
 *     "1,000,000"). "1,000" alone is ambiguous (one thousand, or 1.000 written
 *     with a decimal comma); "1.000,5" is ambiguous (written in pt-BR); any
 *     other comma ("0,5", "1000,02") is refused (`separator`).
 *
 * Blank text is `empty`. Whitespace around the text (a no-break space
 * included) is ignored; whitespace inside it is not a number.
 *
 * This reads what a person typed now, in their language. A value already
 * stored (a reading saved as "1,5" by a pt-BR session, or as a number) is read
 * with `parseNumericValue` (`./units`), which is the same in every locale.
 */
import {
  isPartialMeasurementInput,
  isPartialPtBrMeasurementInput,
  parseMeasurementInput,
  parsePtBrMeasurement,
} from "./calibration-format.js";
import { decimalSeparator, formatLocale } from "./format.js";

export type NumberInputOptions = {
  /** A BCP 47 tag; the UI's active locale (`formatLocale()`) by default. */
  locale?: string;
  /**
   * Whether the field reads thousands grouping ("1.234,5" / "1,234.5"). Off
   * by default: a reading has no grouping.
   */
  grouping?: boolean;
};

export type NumberInputRefusal =
  /** Blank text. */
  | "empty"
  /** Not a number. */
  | "invalid"
  /** Reads as two different numbers; `suggestions` offers the readings. */
  | "ambiguous"
  /** A comma in a decimal-point locale, where it is not grouping. */
  | "separator";

export type NumberInputResult =
  | { ok: true; value: number }
  | {
      ok: false;
      reason: NumberInputRefusal;
      /** The readings to offer for an ambiguous text, written in the locale. */
      suggestions?: string[];
    };

/** Whether `locale` (the active one by default) writes the decimal comma. */
export function usesDecimalComma(locale: string = formatLocale()): boolean {
  return decimalSeparator(locale) === ",";
}

const INVALID: NumberInputResult = { ok: false, reason: "invalid" };
const SEPARATOR: NumberInputResult = { ok: false, reason: "separator" };

const PLAIN_POINT_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
const LEADING_GROUP = /^[1-9]\d{0,2}$/;
const TRAILING_GROUP = /^\d{3}$/;

function isGrouped(groups: readonly string[]): boolean {
  const [first, ...rest] = groups;
  return (
    first !== undefined &&
    rest.length > 0 &&
    LEADING_GROUP.test(first) &&
    rest.every((group) => TRAILING_GROUP.test(group))
  );
}

function countOf(text: string, char: string): number {
  return text.split(char).length - 1;
}

function ambiguous(suggestions?: string[]): NumberInputResult {
  return suggestions
    ? { ok: false, reason: "ambiguous", suggestions }
    : { ok: false, reason: "ambiguous" };
}

function readPlainPoint(trimmed: string): NumberInputResult {
  if (!PLAIN_POINT_NUMBER.test(trimmed)) {
    return trimmed.includes(",") ? SEPARATOR : INVALID;
  }
  const value = Number(trimmed);
  return Number.isFinite(value) ? { ok: true, value } : INVALID;
}

function readGroupedPoint(trimmed: string): NumberInputResult {
  const sign = trimmed.startsWith("-") ? "-" : "";
  let body =
    trimmed.startsWith("-") || trimmed.startsWith("+")
      ? trimmed.slice(1)
      : trimmed;

  let exponent = "";
  const exponentAt = body.search(/e/i);
  if (exponentAt >= 0) {
    const digits = body.slice(exponentAt + 1);
    if (!/^[+-]?\d+$/.test(digits)) return INVALID;
    exponent = `e${digits}`;
    body = body.slice(0, exponentAt);
  }

  if (!/^[\d.,]+$/.test(body) || !/\d/.test(body)) return INVALID;

  const finish = (plain: string): NumberInputResult => {
    const value = Number(`${sign}${plain}${exponent}`);
    return Number.isFinite(value) ? { ok: true, value } : INVALID;
  };
  const commas = countOf(body, ",");
  const points = countOf(body, ".");

  if (points > 1) {
    // "1.000.000" or "1.000.000,5": pt-BR grouping, not a decimal point.
    return /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d*)?$/.test(body)
      ? SEPARATOR
      : INVALID;
  }
  if (commas === 0) return finish(body);

  if (points === 1 && body.indexOf(".") < body.lastIndexOf(",")) {
    // "1.000,5": a thousands point and a decimal comma (pt-BR), or a typo.
    const thousandsFirst = /^[1-9]\d{0,2}\.\d{3},\d*$/.test(body);
    return thousandsFirst
      ? ambiguous([
          `${sign}${body.replace(".", "").replace(",", ".")}${exponent}`,
        ])
      : ambiguous();
  }

  const [integer = "", fraction] = body.split(".");
  const groups = integer.split(",");
  const [lead = "", tail = ""] = groups;
  if (
    groups.length === 2 &&
    fraction === undefined &&
    LEADING_GROUP.test(lead) &&
    TRAILING_GROUP.test(tail)
  ) {
    // "1,000": one thousand, or 1.000 written with a decimal comma.
    return ambiguous([
      `${sign}${lead}.${tail}${exponent}`,
      `${sign}${lead}${tail}${exponent}`,
    ]);
  }
  if (!isGrouped(groups)) return SEPARATOR;
  const digits = groups.join("");
  return finish(fraction === undefined ? digits : `${digits}.${fraction}`);
}

/** Reads `text` as a number in the locale; see the module comment for the rules. */
export function readNumberInput(
  text: string,
  options: NumberInputOptions = {},
): NumberInputResult {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, reason: "empty" };
  const grouping = options.grouping ?? false;

  if (usesDecimalComma(options.locale)) {
    if (grouping) {
      const parsed = parsePtBrMeasurement(trimmed);
      if (parsed.ok) return parsed;
      return parsed.suggestions
        ? {
            ok: false,
            reason: parsed.reason,
            suggestions: parsed.suggestions,
          }
        : { ok: false, reason: parsed.reason };
    }
    const value = parseMeasurementInput(trimmed);
    return value === null ? INVALID : { ok: true, value };
  }

  return grouping ? readGroupedPoint(trimmed) : readPlainPoint(trimmed);
}

/** The number `text` reads as in the locale, or null for anything refused. */
export function parseNumberInput(
  text: string,
  options: NumberInputOptions = {},
): number | null {
  const result = readNumberInput(text, options);
  return result.ok ? result.value : null;
}

/**
 * Whether the read was refused for a reason the person must be told about
 * (`ambiguous`, or a comma where the locale has a decimal point), as opposed
 * to blank or plainly not a number.
 */
export function isSeparatorRefusal(result: NumberInputResult): boolean {
  return (
    !result.ok &&
    (result.reason === "ambiguous" || result.reason === "separator")
  );
}

const PARTIAL_POINT_MANTISSA = /^-?[\d.,]*$/;
const PARTIAL_EXPONENT = /^[+-]?\d*$/;

/**
 * Whether `text` can still become a number while it is being typed, to keep
 * letters out of a number field keystroke by keystroke.
 *
 * In a decimal-comma locale this is the long-standing filter
 * (`isPartialMeasurementInput`, or `isPartialPtBrMeasurementInput` with
 * grouping). In a decimal-point locale it lets commas and points through in
 * any order, so a "1,5" stays on screen for {@link readNumberInput} to refuse
 * with a message, instead of the comma being dropped and the field reading 15.
 * With grouping, an exponent is accepted too, as the reader does.
 */
export function isPartialNumberInput(
  text: string,
  options: NumberInputOptions = {},
): boolean {
  const grouping = options.grouping ?? false;
  if (usesDecimalComma(options.locale)) {
    return grouping
      ? isPartialPtBrMeasurementInput(text)
      : isPartialMeasurementInput(text);
  }
  const exponentAt = grouping ? text.search(/e/i) : -1;
  if (exponentAt < 0) return PARTIAL_POINT_MANTISSA.test(text);
  const mantissa = text.slice(0, exponentAt);
  return (
    /\d/.test(mantissa) &&
    PARTIAL_POINT_MANTISSA.test(mantissa) &&
    PARTIAL_EXPONENT.test(text.slice(exponentAt + 1))
  );
}

/**
 * A number as the text of an editable field, in the locale: every digit of
 * the number kept (`String(value)`, an exponent included), no grouping, the
 * locale's decimal separator ("1,5" in pt-BR, "1.5" in en). It reads back to
 * the same number with {@link readNumberInput}. Empty for a non-finite value.
 */
export function formatNumberInput(
  value: number | null | undefined,
  locale: string = formatLocale(),
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const text = String(value);
  return usesDecimalComma(locale) ? text.replace(".", ",") : text;
}
