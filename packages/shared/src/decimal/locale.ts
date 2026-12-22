import { formatLocale } from "../format.js";
import {
  isPartialNumberInput,
  numberConvention,
  readLocaleNumber,
  usesDecimalComma,
  type LocaleNumberReading,
  type NumberInputOptions,
  type NumberInputRefused,
} from "../number-input.js";
import { parseStrictDecimal } from "./exact.js";

export type DecimalInputResult =
  | { ok: true; text: string }
  | NumberInputRefused;

function writtenText(reading: LocaleNumberReading): DecimalInputResult {
  if (!reading.ok) return reading;
  const [whole = "", fraction = ""] = reading.plain.split(".");
  const integer = whole.replace(/^0+/, "") || "0";
  const zero = /^0*$/.test(`${integer}${fraction}`);
  const sign = reading.sign === "-" && !zero ? "-" : "";
  const point = fraction === "" ? "" : `.${fraction}`;
  const exponentMatch = /^e([+-]?)0*(\d+)$/i.exec(reading.exponent);
  const exponentDigits = exponentMatch?.[2] ?? "0";
  const exponent =
    exponentDigits === "0"
      ? ""
      : `e${exponentMatch?.[1] === "-" ? "-" : ""}${exponentDigits}`;
  const text = `${sign}${integer}${point}${exponent}`;
  return parseStrictDecimal(text) === null
    ? { ok: false, reason: "invalid" }
    : { ok: true, text };
}

export function readDecimalInput(
  text: string,
  options: Pick<NumberInputOptions, "locale"> = {},
): DecimalInputResult {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, reason: "empty" };
  return writtenText(
    readLocaleNumber(trimmed, numberConvention(options.locale)),
  );
}

export function parseDecimalInput(
  text: string,
  options: Pick<NumberInputOptions, "locale"> = {},
): string | null {
  const result = readDecimalInput(text, options);
  return result.ok ? result.text : null;
}

export function isPartialDecimalInput(
  text: string,
  options: Pick<NumberInputOptions, "locale"> = {},
): boolean {
  return isPartialNumberInput(text, { locale: options.locale, grouping: true });
}

const WRITTEN_DECIMAL = /^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/;

export function formatDecimalInput(
  text: string | null | undefined,
  locale: string = formatLocale(),
): string {
  if (typeof text !== "string") return "";
  const match = WRITTEN_DECIMAL.exec(text);
  if (!match) return "";
  const [, sign = "", whole = "", fraction, exponent] = match;
  const separator = usesDecimalComma(locale) ? "," : ".";
  const point = fraction === undefined ? "" : `${separator}${fraction}`;
  return `${sign}${whole}${point}${exponent === undefined ? "" : `e${exponent}`}`;
}
