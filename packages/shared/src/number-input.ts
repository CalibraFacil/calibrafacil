/**
 * The one reader for a number a person types or pastes into the UI, in the
 * active UI language. It decides which character is the decimal separator;
 * what it is not sure of it refuses, never guesses (a misread reading is worse
 * than a refusal).
 *
 * The rules follow the locale's convention ({@link numberConvention}), read
 * from its own separators:
 *
 * - **Decimal comma, point grouping (pt-BR; Spanish as written in Colombia,
 *   Chile, Argentina)** reads exactly as the app always has: without grouping,
 *   {@link parseMeasurementInput} (one comma or one point is the decimal,
 *   "1,5" and "1.5" are 1.5); with grouping, {@link parsePtBrMeasurement}
 *   ("1.000,0011"; "1.000" refused as ambiguous).
 * - **Decimal point, comma grouping (en; Spanish as written in Mexico and the
 *   es-419 default)**: the point is the decimal separator.
 *   - Without grouping: an optional sign, digits with one point, an optional
 *     exponent ("1.5", "-.5", "1.5e-3"). Any comma is refused (`separator`):
 *     "1,5" could be 1.5 or 15.
 *   - With grouping: commas in groups of exactly three digits after a one to
 *     three digit lead not starting with 0, then the point ("1,234.5",
 *     "1,000,000"). "1,000" alone is ambiguous (one thousand, or 1.000 written
 *     with a decimal comma); "1.000,5" is ambiguous (written in pt-BR); any
 *     other comma ("0,5", "1000,02") is refused (`separator`).
 * - **Decimal comma, space grouping (fr-CA, which Intl writes "1 234,5" with a
 *   no-break space)**:
 *   - Without grouping: as pt-BR, one comma or one point is the decimal
 *     ("1,5", "1.5"); the point never groups in French, so it can only be a
 *     decimal here. Whitespace inside is not a number.
 *   - With grouping: the comma is the decimal; a space, a no-break space
 *     (U+00A0), a narrow no-break space (U+202F) or a thin space (U+2009)
 *     groups thousands, in groups of exactly three digits after a one to three
 *     digit lead not starting with 0 ("1 234,5", "1 000 000"). A point is the
 *     decimal only in a plain number not shaped like a thousands group
 *     ("12.5", "0.123", "1000.02"). Every other point is refused as
 *     `ambiguous`, offering the readings in French: "1.000" (1,000 or
 *     1 000?), "1.000.000" and "1.234,5" (point grouping), "1,234.5" (written
 *     in English), a point next to space grouping ("1 234.5").
 *
 * Blank text is `empty`. Whitespace around the text (a no-break space
 * included) is ignored; whitespace inside it is not a number, except as
 * fr-CA grouping.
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
import { decimalSeparator, formatLocale, groupSeparator } from "./format.js";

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

/**
 * How `locale` (the active one by default) writes a number, which decides how
 * typed text is read:
 *
 * - `comma-point`: decimal comma, point grouping ("1.234,5": pt-BR, es-CO,
 *   es-CL, es-AR, es-ES);
 * - `point-comma`: decimal point, comma grouping ("1,234.5": en, es-419,
 *   es-MX);
 * - `comma-space`: decimal comma, space grouping ("1 234,5": fr-CA, fr,
 *   es-CR). A decimal-comma locale whose grouping is neither a point nor a
 *   space reads this way too: its grouping is refused, never guessed.
 */
export type NumberConvention = "comma-point" | "point-comma" | "comma-space";

export function numberConvention(
  locale: string = formatLocale(),
): NumberConvention {
  if (decimalSeparator(locale) !== ",") return "point-comma";
  return groupSeparator(locale) === "." ? "comma-point" : "comma-space";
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

/** The characters fr-CA groups thousands with: what people type and Intl writes. */
const SPACE_GROUP = /[ \u00a0\u2009\u202f]/;
const SPACE_GROUPS = /[ \u00a0\u2009\u202f]/g;
/** How a suggested reading groups thousands: a no-break space, as Intl writes. */
const NBSP = "\u00a0";

function groupWithSpaces(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

/** A fr-CA reading of an integer part and a fraction: "1 234,5". */
function spaceReading(
  sign: string,
  integer: string,
  fraction: string | undefined,
  exponent: string,
): string {
  const grouped = groupWithSpaces(integer);
  return `${sign}${fraction === undefined ? grouped : `${grouped},${fraction}`}${exponent}`;
}

function readGroupedSpace(trimmed: string): NumberInputResult {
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

  if (!/^[\d.,\u0020\u00a0\u2009\u202f]+$/.test(body) || !/\d/.test(body)) {
    return INVALID;
  }

  const finish = (plain: string): NumberInputResult => {
    const value = Number(`${sign}${plain}${exponent}`);
    return Number.isFinite(value) ? { ok: true, value } : INVALID;
  };
  const commas = countOf(body, ",");
  const points = countOf(body, ".");
  const spaced = SPACE_GROUP.test(body);
  if (commas > 1) return INVALID;

  if (points > 0) {
    if (spaced) {
      // "1 234.5": space grouping and a decimal point, or a typo.
      const [integer = "", fraction] = body.split(".");
      const groups = integer.split(SPACE_GROUP);
      return points === 1 &&
        commas === 0 &&
        isGrouped(groups) &&
        /^\d*$/.test(fraction ?? "")
        ? ambiguous([spaceReading(sign, groups.join(""), fraction, exponent)])
        : ambiguous();
    }
    if (commas === 1) {
      const pointGrouped = /^[1-9]\d{0,2}(?:\.\d{3})+,(\d*)$/.exec(body);
      if (pointGrouped) {
        // "1.234,5": point grouping (pt-BR, Europe), not the French way.
        const [integer = ""] = body.split(",");
        return ambiguous([
          spaceReading(
            sign,
            integer.replaceAll(".", ""),
            pointGrouped[1],
            exponent,
          ),
        ]);
      }
      const commaGrouped = /^[1-9]\d{0,2}(?:,\d{3})+\.(\d*)$/.exec(body);
      if (commaGrouped) {
        // "1,234.5": written in English.
        const [integer = ""] = body.split(".");
        return ambiguous([
          spaceReading(
            sign,
            integer.replaceAll(",", ""),
            commaGrouped[1],
            exponent,
          ),
        ]);
      }
      return ambiguous();
    }
    const groups = body.split(".");
    if (points > 1) {
      // "1.000.000": point grouping, the one reading offered.
      return isGrouped(groups)
        ? ambiguous([spaceReading(sign, groups.join(""), undefined, exponent)])
        : INVALID;
    }
    const [integer = "", fraction = ""] = groups;
    if (LEADING_GROUP.test(integer) && TRAILING_GROUP.test(fraction)) {
      // "1.000": one (a decimal point), or one thousand (point grouping).
      return ambiguous([
        spaceReading(sign, integer, fraction, exponent),
        spaceReading(sign, `${integer}${fraction}`, undefined, exponent),
      ]);
    }
    return finish(body);
  }

  const [integer = "", fraction] = body.split(",");
  if (!spaced) {
    return /^\d*$/.test(integer) && (integer !== "" || fraction)
      ? finish(fraction === undefined ? integer : `${integer}.${fraction}`)
      : INVALID;
  }
  if (fraction !== undefined && SPACE_GROUP.test(fraction)) return INVALID;
  const groups = integer.split(SPACE_GROUP);
  if (!isGrouped(groups)) return INVALID;
  const digits = integer.replace(SPACE_GROUPS, "");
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
  const convention = numberConvention(options.locale);

  if (convention === "comma-space" && grouping)
    return readGroupedSpace(trimmed);
  if (convention !== "point-comma") {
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
const PARTIAL_SPACE_MANTISSA = /^-?[\d.\u0020\u00a0\u2009\u202f]*(?:,\d*)?$/;
const PARTIAL_EXPONENT = /^[+-]?\d*$/;

/**
 * fr-CA with grouping: digits, spaces and points (whether they are well placed
 * is for the reader, which refuses a point it cannot read with a message),
 * then at most one comma and its decimals, then optionally an exponent.
 */
function isPartialSpaceGroupedInput(text: string): boolean {
  const exponentAt = text.search(/e/i);
  if (exponentAt < 0) return PARTIAL_SPACE_MANTISSA.test(text);
  const mantissa = text.slice(0, exponentAt);
  return (
    /\d/.test(mantissa) &&
    PARTIAL_SPACE_MANTISSA.test(mantissa) &&
    PARTIAL_EXPONENT.test(text.slice(exponentAt + 1))
  );
}

/**
 * Whether `text` can still become a number while it is being typed, to keep
 * letters out of a number field keystroke by keystroke.
 *
 * In a decimal-comma locale this is the long-standing filter
 * (`isPartialMeasurementInput`, or `isPartialPtBrMeasurementInput` with
 * grouping; fr-CA with grouping lets spaces through as well). In a decimal-point locale it lets commas and points through in
 * any order, so a "1,5" stays on screen for {@link readNumberInput} to refuse
 * with a message, instead of the comma being dropped and the field reading 15.
 * With grouping, an exponent is accepted too, as the reader does.
 */
export function isPartialNumberInput(
  text: string,
  options: NumberInputOptions = {},
): boolean {
  const grouping = options.grouping ?? false;
  const convention = numberConvention(options.locale);
  if (convention === "comma-space" && grouping) {
    return isPartialSpaceGroupedInput(text);
  }
  if (convention === "comma-point") {
    return grouping
      ? isPartialPtBrMeasurementInput(text)
      : isPartialMeasurementInput(text);
  }
  if (convention === "comma-space") return isPartialMeasurementInput(text);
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
 * locale's decimal separator ("1,5" in pt-BR and fr-CA, "1.5" in en). It reads back to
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
