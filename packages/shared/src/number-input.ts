import {
  isPartialMeasurementInput,
  isPartialPtBrMeasurementInput,
  parseMeasurementInput,
  parsePtBrMeasurement,
} from "./calibration-format.js";
import { decimalSeparator, formatLocale, groupSeparator } from "./format.js";

export type NumberInputOptions = {
  locale?: string;
  grouping?: boolean;
};

export type NumberInputRefusal =
  | "empty"
  | "invalid"
  | "ambiguous"
  | "separator";

export type NumberInputRefused = {
  ok: false;
  reason: NumberInputRefusal;
  suggestions?: string[];
};

export type NumberInputResult =
  | { ok: true; value: number }
  | NumberInputRefused;

type Reading =
  | { ok: true; sign: string; plain: string; exponent: string }
  | NumberInputRefused;

export function usesDecimalComma(locale: string = formatLocale()): boolean {
  return decimalSeparator(locale) === ",";
}

export type NumberConvention = "comma-point" | "point-comma" | "comma-space";

export function numberConvention(
  locale: string = formatLocale(),
): NumberConvention {
  if (decimalSeparator(locale) !== ",") return "point-comma";
  return groupSeparator(locale) === "." ? "comma-point" : "comma-space";
}

const INVALID: NumberInputRefused = { ok: false, reason: "invalid" };
const SEPARATOR: NumberInputRefused = { ok: false, reason: "separator" };

const PLAIN_POINT_NUMBER = /^([+-]?)(\d+(?:\.\d*)?|\.\d+)(e[+-]?\d+)?$/i;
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

function ambiguous(suggestions?: string[]): NumberInputRefused {
  return suggestions
    ? { ok: false, reason: "ambiguous", suggestions }
    : { ok: false, reason: "ambiguous" };
}

function reading(sign: string, plain: string, exponent: string): Reading {
  return { ok: true, sign, plain, exponent };
}

function readPlainPoint(trimmed: string): Reading {
  const match = PLAIN_POINT_NUMBER.exec(trimmed);
  if (!match) {
    return trimmed.includes(",") ? SEPARATOR : INVALID;
  }
  return reading(match[1] ?? "", match[2] ?? "", match[3] ?? "");
}

function readGroupedPoint(trimmed: string): Reading {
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

  const finish = (plain: string): Reading => reading(sign, plain, exponent);
  const commas = countOf(body, ",");
  const points = countOf(body, ".");

  if (points > 1) {
    return /^[1-9]\d{0,2}(?:\.\d{3})+(?:,\d*)?$/.test(body)
      ? SEPARATOR
      : INVALID;
  }
  if (commas === 0) return finish(body);

  if (points === 1 && body.indexOf(".") < body.lastIndexOf(",")) {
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
    return ambiguous([
      `${sign}${lead}.${tail}${exponent}`,
      `${sign}${lead}${tail}${exponent}`,
    ]);
  }
  if (!isGrouped(groups)) return SEPARATOR;
  const digits = groups.join("");
  return finish(fraction === undefined ? digits : `${digits}.${fraction}`);
}

const SPACE_GROUP = /[ \u00a0\u2009\u202f]/;
const SPACE_GROUPS = /[ \u00a0\u2009\u202f]/g;
const NBSP = "\u00a0";

function groupWithSpaces(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
}

function spaceReading(
  sign: string,
  integer: string,
  fraction: string | undefined,
  exponent: string,
): string {
  const grouped = groupWithSpaces(integer);
  return `${sign}${fraction === undefined ? grouped : `${grouped},${fraction}`}${exponent}`;
}

function readGroupedSpace(trimmed: string): Reading {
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

  const finish = (plain: string): Reading => reading(sign, plain, exponent);
  const commas = countOf(body, ",");
  const points = countOf(body, ".");
  const spaced = SPACE_GROUP.test(body);
  if (commas > 1) return INVALID;

  if (points > 0) {
    if (spaced) {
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
      return isGrouped(groups)
        ? ambiguous([spaceReading(sign, groups.join(""), undefined, exponent)])
        : INVALID;
    }
    const [integer = "", fraction = ""] = groups;
    if (LEADING_GROUP.test(integer) && TRAILING_GROUP.test(fraction)) {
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

function readGroupedComma(trimmed: string): Reading {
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

  const finish = (plain: string): Reading => reading(sign, plain, exponent);
  const commas = countOf(body, ",");
  const points = countOf(body, ".");
  if (commas > 1) return INVALID;

  if (commas === 1) {
    if (points === 0) return finish(body.replace(",", "."));
    if (body.indexOf(",") < body.lastIndexOf(".")) {
      const thousandsFirst = /^[1-9]\d{0,2}(?:,\d{3})+\.\d*$/.test(body);
      return thousandsFirst
        ? ambiguous([
            `${sign}${body.replaceAll(",", "").replace(".", ",")}${exponent}`,
          ])
        : ambiguous();
    }
    const [integer = "", fraction = ""] = body.split(",");
    if (!isGrouped(integer.split("."))) return INVALID;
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

  return isGrouped(groups) ? finish(groups.join("")) : INVALID;
}

function numberOf(result: Reading): NumberInputResult {
  if (!result.ok) return result;
  const value = Number(`${result.sign}${result.plain}${result.exponent}`);
  return Number.isFinite(value) ? { ok: true, value } : INVALID;
}

export type LocaleNumberReading = Reading;

const PASTED_MINUS = /^[\u2212\u2010\u2011\u2013\uFE63\uFF0D](?=[\d.,]|$)/;

const PASTED_EXPONENT_MINUS = /([eE])[\u2212\u2010\u2011\u2013\uFE63\uFF0D](?=\d)/;

export function withAsciiMinus(text: string): string {
  return text
    .replace(PASTED_MINUS, "-")
    .replace(PASTED_EXPONENT_MINUS, "$1-");
}

export function readLocaleNumber(
  written: string,
  convention: NumberConvention,
): Reading {
  const trimmed = withAsciiMinus(written);
  switch (convention) {
    case "point-comma":
      return readGroupedPoint(trimmed);
    case "comma-point":
      return readGroupedComma(trimmed);
    case "comma-space":
      return readGroupedSpace(trimmed);
  }
}

export function readNumberInput(
  text: string,
  options: NumberInputOptions = {},
): NumberInputResult {
  const trimmed = withAsciiMinus(text.trim());
  if (trimmed === "") return { ok: false, reason: "empty" };
  const grouping = options.grouping ?? false;
  const convention = numberConvention(options.locale);

  if (convention === "comma-space" && grouping)
    return numberOf(readGroupedSpace(trimmed));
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

  return numberOf(
    grouping ? readGroupedPoint(trimmed) : readPlainPoint(trimmed),
  );
}

export function parseNumberInput(
  text: string,
  options: NumberInputOptions = {},
): number | null {
  const result = readNumberInput(text, options);
  return result.ok ? result.value : null;
}

export function isSeparatorRefusal(
  result: { ok: true } | NumberInputRefused,
): boolean {
  return (
    !result.ok &&
    (result.reason === "ambiguous" || result.reason === "separator")
  );
}

const PARTIAL_POINT_MANTISSA = /^-?[\d.,]*$/;
const PARTIAL_SPACE_MANTISSA = /^-?[\d.\u0020\u00a0\u2009\u202f]*(?:,\d*)?$/;
const PARTIAL_EXPONENT = /^[+-]?\d*$/;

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

export function isPartialNumberInput(
  written: string,
  options: NumberInputOptions = {},
): boolean {
  const text = withAsciiMinus(written);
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

export function formatNumberInput(
  value: number | null | undefined,
  locale: string = formatLocale(),
): string {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  const text = String(value);
  return usesDecimalComma(locale) ? text.replace(".", ",") : text;
}
