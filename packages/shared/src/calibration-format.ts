import { decimalSeparator } from "./format.js";

export interface CalibrationValueFormatOptions {
  maxFractionDigits?: number;
  significantDigits?: number;
  maxAdaptiveFractionDigits?: number;
  /**
   * Default: the active locale's ("," in pt-BR, the server's only locale, so
   * the certificate reads the comma; "." in en). "." where a machine reads
   * the text.
   */
  decimalSeparator?: "." | ",";
  wrapArrays?: boolean;
}

/**
 * Parse a measurement typed by a person: one decimal separator,
 * comma (pt-BR) or point, an optional sign and exponent, no thousands grouping
 * ("1.234,5" is refused: ambiguous for a reading). Null when it is not a number.
 */
export function parseMeasurementInput(text: string): number | null {
  const trimmed = text.trim();
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

export type PtBrMeasurementParse =
  | { ok: true; value: number }
  | {
      ok: false;
      /**
       * `ambiguous`: the text reads as two different numbers ("1.000" is one,
       * or one thousand), so it is refused instead of guessed. `invalid`: not a
       * number.
       */
      reason: "ambiguous" | "invalid";
      /** The readings to offer for an ambiguous text, as pt-BR text. */
      suggestions?: string[];
    };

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

function ambiguous(suggestions?: string[]): PtBrMeasurementParse {
  return suggestions
    ? { ok: false, reason: "ambiguous", suggestions }
    : { ok: false, reason: "ambiguous" };
}

function countOf(text: string, char: string): number {
  return text.split(char).length - 1;
}

/**
 * Parse a number typed by a person in pt-BR, where the app itself shows
 * "1.000,0011": the comma is the decimal separator and the point groups
 * thousands. What is not certain is refused, never guessed:
 *
 * - a comma alone is the decimal ("100,003", ",5");
 * - points in groups of exactly three digits (the first one to three digits,
 *   not starting with 0), then at most one comma last, are grouping
 *   ("1.000.000", "1.000,0011");
 * - one point and a comma before it ("1,000.5") is ambiguous;
 * - one point and exactly three digits after a one-to-three digit integer
 *   ("1.000") is ambiguous: it is one, or one thousand. Any other single point
 *   is a decimal ("0.123", "1000.02", "100.0001");
 * - anything else (letters, two commas, a stray group) is invalid.
 *
 * A leading sign and an exponent ("1,5e-3") are accepted. For raw machine text
 * with one decimal separator and no grouping, see `parseMeasurementInput`.
 */
export function parsePtBrMeasurement(text: string): PtBrMeasurementParse {
  const invalid: PtBrMeasurementParse = { ok: false, reason: "invalid" };
  const trimmed = text.trim();
  const sign = trimmed.startsWith("-") ? "-" : "";
  let body =
    trimmed.startsWith("-") || trimmed.startsWith("+")
      ? trimmed.slice(1)
      : trimmed;

  let exponent = "";
  const exponentAt = body.search(/e/i);
  if (exponentAt >= 0) {
    const digits = body.slice(exponentAt + 1);
    if (!/^[+-]?\d+$/.test(digits)) return invalid;
    exponent = `e${digits}`;
    body = body.slice(0, exponentAt);
  }

  if (!/^[\d.,]+$/.test(body) || !/\d/.test(body)) return invalid;

  const finish = (plain: string): PtBrMeasurementParse => {
    const value = Number(`${sign}${plain}${exponent}`);
    return Number.isFinite(value) ? { ok: true, value } : invalid;
  };
  const commas = countOf(body, ",");
  const points = countOf(body, ".");
  if (commas > 1) return invalid;

  if (commas === 1) {
    if (points === 0) return finish(body.replace(",", "."));
    if (body.indexOf(",") < body.lastIndexOf(".")) {
      // "1,000.5": a thousands comma and a decimal point (en-US), or a typo.
      const thousandsFirst = /^[1-9]\d{0,2}(?:,\d{3})+\.\d*$/.test(body);
      return thousandsFirst
        ? ambiguous([
            `${sign}${body.replaceAll(",", "").replace(".", ",")}${exponent}`,
          ])
        : ambiguous();
    }
    const [integer = "", fraction = ""] = body.split(",");
    if (!isGrouped(integer.split("."))) return invalid;
    return finish(`${integer.replaceAll(".", "")}.${fraction}`);
  }

  if (points === 0) return finish(body);

  const groups = body.split(".");
  if (points === 1) {
    const [integer = "", fraction = ""] = groups;
    if (LEADING_GROUP.test(integer) && TRAILING_GROUP.test(fraction)) {
      return ambiguous([
        `${sign}${integer},${fraction}${exponent}`,
        `${sign}${integer}${fraction}${exponent}`,
      ]);
    }
    return finish(body);
  }

  return isGrouped(groups) ? finish(groups.join("")) : invalid;
}

/** The refusal text for an ambiguous number: offers each reading ("1,000 ou 1000?"). */
export function ambiguousNumberMessage(
  text: string,
  suggestions?: readonly string[],
): string {
  const typed = `“${text.trim()}”`;
  return suggestions && suggestions.length > 0
    ? `${typed} é ambíguo: quis dizer ${suggestions.join(" ou ")}? Use a vírgula como separador decimal`
    : `${typed} é ambíguo: use a vírgula como separador decimal e o ponto só para milhares`;
}

/** Whether `text` can still become a measurement while it is being typed. */
export function isPartialMeasurementInput(text: string): boolean {
  return /^-?\d*(?:[.,]\d*)?$/.test(text);
}

const PARTIAL_PT_BR_MANTISSA = /^-?[\d.]*(?:,\d*)?$/;
const PARTIAL_EXPONENT = /^[+-]?\d*$/;

/**
 * Whether `text` can still become a pt-BR number (`parsePtBrMeasurement`) while
 * it is being typed: an optional minus, digits with points for grouping, then
 * at most one comma and its decimals ("1.000,00", "-0,"), then optionally an
 * exponent the parser reads too ("1,5e", "1,5e-", "1,5e-3"). Whether the points
 * are well placed is for the parser: a half-typed "1.0" must pass.
 */
export function isPartialPtBrMeasurementInput(text: string): boolean {
  const exponentAt = text.search(/e/i);
  if (exponentAt < 0) return PARTIAL_PT_BR_MANTISSA.test(text);
  const mantissa = text.slice(0, exponentAt);
  return (
    /\d/.test(mantissa) &&
    PARTIAL_PT_BR_MANTISSA.test(mantissa) &&
    PARTIAL_EXPONENT.test(text.slice(exponentAt + 1))
  );
}

/** A machine-formatted number ("12.5", "-0.003") with the pt-BR decimal comma. */
export function withDecimalComma(text: string): string {
  return text.replace(".", ",");
}

const NUMERIC_STRING_PATTERN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

function isNumericValue(value: unknown): value is number | string {
  if (typeof value === "number") return Number.isFinite(value);
  return typeof value === "string" && NUMERIC_STRING_PATTERN.test(value.trim());
}

function trimTrailingZeros(value: string): string {
  if (!value.includes(".")) return value;
  return value.replace(/(\.\d*?[1-9])0+$/, "$1").replace(/\.0+$/, "");
}

function separatorOf(options: CalibrationValueFormatOptions): "." | "," {
  return options.decimalSeparator ?? (decimalSeparator() === "." ? "." : ",");
}

export function formatCalibrationNumber(
  value: number | string,
  options: CalibrationValueFormatOptions = {},
): string {
  const numericValue = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(numericValue)) return String(value);

  const maxFractionDigits = options.maxFractionDigits ?? 6;
  const significantDigits = options.significantDigits ?? 6;
  const maxAdaptiveFractionDigits = options.maxAdaptiveFractionDigits ?? 12;
  const abs = Math.abs(numericValue);

  if (abs === 0) return "0";

  let fractionDigits = maxFractionDigits;
  if (abs < 10 ** -maxFractionDigits) {
    fractionDigits = Math.min(
      maxAdaptiveFractionDigits,
      Math.ceil(-Math.log10(abs)) + significantDigits - 1,
    );
  }

  const formatted = trimTrailingZeros(numericValue.toFixed(fractionDigits));
  return separatorOf(options) === "," ? formatted.replace(".", ",") : formatted;
}

export function formatCalibrationValue(
  value: unknown,
  options: CalibrationValueFormatOptions = {},
): string {
  if (value === null || value === undefined || value === "") return "-";

  if (Array.isArray(value)) {
    const formatted = value
      .map((item) => formatCalibrationValue(item, options))
      // With the decimal comma, "; " keeps "1,5; 2,3" readable as two values.
      .join(separatorOf(options) === "," ? "; " : ", ");
    return options.wrapArrays ? `[${formatted}]` : formatted;
  }

  if (isNumericValue(value)) {
    return formatCalibrationNumber(value, options);
  }

  return String(value);
}
