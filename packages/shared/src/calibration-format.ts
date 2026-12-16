import { decimalSeparator } from "./format.js";

export interface CalibrationValueFormatOptions {
  maxFractionDigits?: number;
  significantDigits?: number;
  maxAdaptiveFractionDigits?: number;
  decimalSeparator?: "." | ",";
  wrapArrays?: boolean;
}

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
      reason: "ambiguous" | "invalid";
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

export function ambiguousNumberMessage(
  text: string,
  suggestions?: readonly string[],
): string {
  const typed = `“${text.trim()}”`;
  return suggestions && suggestions.length > 0
    ? `${typed} é ambíguo: quis dizer ${suggestions.join(" ou ")}? Use a vírgula como separador decimal`
    : `${typed} é ambíguo: use a vírgula como separador decimal e o ponto só para milhares`;
}

export function isPartialMeasurementInput(text: string): boolean {
  return /^-?\d*(?:[.,]\d*)?$/.test(text);
}

const PARTIAL_PT_BR_MANTISSA = /^-?[\d.]*(?:,\d*)?$/;
const PARTIAL_EXPONENT = /^[+-]?\d*$/;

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
      .join(separatorOf(options) === "," ? "; " : ", ");
    return options.wrapArrays ? `[${formatted}]` : formatted;
  }

  if (isNumericValue(value)) {
    return formatCalibrationNumber(value, options);
  }

  return String(value);
}

function expandExponent(text: string): string {
  const match = /^([+-]?)(\d+)(?:\.(\d*))?e([+-]?\d+)$/i.exec(text);
  if (!match) return text;
  const [, sign = "", whole = "", fraction = "", exponentText = "0"] = match;
  const digits = `${whole}${fraction}`;
  const point = whole.length + Number(exponentText);
  const plain =
    point <= 0
      ? `0.${"0".repeat(-point)}${digits}`
      : point >= digits.length
        ? `${digits}${"0".repeat(point - digits.length)}`
        : `${digits.slice(0, point)}.${digits.slice(point)}`;
  const trimmed = plain.replace(/^0+(?=\d)/, "");
  return `${sign === "-" ? "-" : ""}${trimmed}`;
}

function capturedNumberText(value: number | string): string {
  if (typeof value === "string") {
    const trimmed = value.trim().replace(/^\+/, "");
    return /e/i.test(trimmed) ? expandExponent(trimmed) : trimmed;
  }
  return expandExponent(String(Number(value.toPrecision(15))));
}

export function formatCapturedValue(
  value: unknown,
  options: Pick<CalibrationValueFormatOptions, "decimalSeparator"> = {},
): string {
  if (value === null || value === undefined || value === "") return "-";

  if (Array.isArray(value)) {
    return value
      .map((item) => formatCapturedValue(item, options))
      .join(separatorOf(options) === "," ? "; " : ", ");
  }

  if (isNumericValue(value)) {
    const text = capturedNumberText(value);
    return separatorOf(options) === "," ? text.replace(".", ",") : text;
  }

  return String(value);
}
