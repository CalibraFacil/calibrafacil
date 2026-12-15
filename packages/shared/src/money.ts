import {
  FALLBACK_CURRENCY,
  currencySymbol,
  decimalSeparator,
  formatLocale,
  groupSeparator,
} from "./format.js";
import { translateUiText, uiText, uiTextRecord } from "./ui-text.js";

export type MoneyParseFailure =
  | "empty"
  | "malformed"
  | "ambiguous"
  | "negative"
  | "too_large";

export type MoneyParseResult =
  | { ok: true; cents: number }
  | { ok: false; reason: MoneyParseFailure };

export type ParseMoneyOptions = {
  allowNegative?: boolean;
  locale?: string;
  currency?: string;
};

export const MONEY_PARSE_FAILURE_MESSAGES: Record<MoneyParseFailure, string> =
  uiTextRecord({
    empty: uiText("Informe um valor"),
    malformed: uiText("Valor inválido. Use o formato 1.234,56"),
    ambiguous: uiText("Valor ambíguo. Use o formato 1.234,56"),
    negative: uiText("O valor não pode ser negativo"),
    too_large: uiText("Valor muito grande"),
  });

const POINT_DECIMAL_FORMAT_MESSAGES = {
  malformed: uiText("Valor inválido. Use o formato 1,234.56"),
  ambiguous: uiText("Valor ambíguo. Use o formato 1,234.56"),
} as const;

const SPACE_GROUPED_FORMAT_MESSAGES = {
  malformed: uiText("Valor inválido. Use o formato 1 234,56"),
  ambiguous: uiText("Valor ambíguo. Use o formato 1 234,56"),
} as const;

export function moneyParseFailureMessage(
  reason: MoneyParseFailure,
  locale?: string,
): string {
  if (reason === "malformed" || reason === "ambiguous") {
    const separators = separatorsOf(locale);
    if (separators === POINT_DECIMAL) {
      return translateUiText(POINT_DECIMAL_FORMAT_MESSAGES[reason]);
    }
    if (separators === SPACE_GROUPED) {
      return translateUiText(SPACE_GROUPED_FORMAT_MESSAGES[reason]);
    }
  }
  return MONEY_PARSE_FAILURE_MESSAGES[reason];
}

type Separators = {
  mark: "," | ".";
  group: "," | "." | " ";
  thousandsGrouped: RegExp;
};

const COMMA_DECIMAL: Separators = {
  mark: ",",
  group: ".",
  thousandsGrouped: /^[1-9]\d{0,2}(?:\.\d{3})+$/,
};
const POINT_DECIMAL: Separators = {
  mark: ".",
  group: ",",
  thousandsGrouped: /^[1-9]\d{0,2}(?:,\d{3})+$/,
};
const SPACE_GROUPED: Separators = {
  mark: ",",
  group: " ",
  thousandsGrouped: /^[1-9]\d{0,2}(?: \d{3})+$/,
};

const SPACES = /[\u00a0\u2009\u202f]/g;
const POINT_DECIMAL_AMOUNT = /^\d+\.\d{1,2}$/;

const PLAIN_DIGITS = /^\d+$/;
const MARK_FRACTION = /^\d{1,2}$/;
const CURRENCY_PREFIX = /^R\$/i;
function withoutCurrencySuffix(text: string): string | null {
  if (!text.toUpperCase().endsWith("R$")) return null;
  return text.slice(0, -2).trimEnd();
}

function currencyMarkers(
  currency: string | undefined,
  locale: string | undefined,
): string[] {
  const code = currency || FALLBACK_CURRENCY;
  const symbol = currencySymbol(code, locale ?? formatLocale());
  return [...new Set([symbol, code.toUpperCase()])]
    .filter((marker) => marker !== "" && !/^R\$$/i.test(marker))
    .sort((a, b) => b.length - a.length);
}

function stripLeading(text: string, marker: string): string | null {
  return text.toUpperCase().startsWith(marker.toUpperCase())
    ? text.slice(marker.length).trimStart()
    : null;
}

function stripTrailing(text: string, marker: string): string | null {
  return text.toUpperCase().endsWith(marker.toUpperCase())
    ? text.slice(0, text.length - marker.length).trimEnd()
    : null;
}

function fail(reason: MoneyParseFailure): MoneyParseResult {
  return { ok: false, reason };
}

function splitAmount(
  text: string,
  { mark, group, thousandsGrouped }: Separators,
): { integer: string; fraction: string } | MoneyParseFailure {
  const body = group === " " ? text.replace(SPACES, " ") : text;
  if (group === " " && body.includes(".")) {
    if (POINT_DECIMAL_AMOUNT.test(body)) {
      const [integer = "", fraction = ""] = body.split(".");
      return { integer, fraction };
    }
    return /^[\d., ]+$/.test(body) ? "ambiguous" : "malformed";
  }
  const markCount = body.split(mark).length - 1;

  if (markCount > 1) return "ambiguous";

  if (markCount === 1) {
    const [integerText = "", fractionText = ""] = body.split(mark);
    if (!MARK_FRACTION.test(fractionText)) {
      return fractionText.includes(group) ? "ambiguous" : "malformed";
    }
    if (PLAIN_DIGITS.test(integerText)) {
      return { integer: integerText, fraction: fractionText };
    }
    if (thousandsGrouped.test(integerText)) {
      return {
        integer: integerText.replaceAll(group, ""),
        fraction: fractionText,
      };
    }
    return integerText.includes(group) ? "ambiguous" : "malformed";
  }

  if (!body.includes(group)) {
    return PLAIN_DIGITS.test(body)
      ? { integer: body, fraction: "" }
      : "malformed";
  }

  const groupCount = body.split(group).length - 1;
  if (groupCount === 1 && group !== " ") {
    const [integerText = "", fractionText = ""] = body.split(group);
    if (PLAIN_DIGITS.test(integerText) && MARK_FRACTION.test(fractionText)) {
      return { integer: integerText, fraction: fractionText };
    }
  }
  if (thousandsGrouped.test(body)) {
    return { integer: body.replaceAll(group, ""), fraction: "" };
  }
  return /^[\d., ]+$/.test(body) && /^[\d.,]+$/.test(body.replaceAll(group, ""))
    ? "ambiguous"
    : "malformed";
}

function separatorsOf(locale: string | undefined): Separators {
  if (decimalSeparator(locale) === ".") return POINT_DECIMAL;
  return groupSeparator(locale) === "." ? COMMA_DECIMAL : SPACE_GROUPED;
}

export function parseMoneyToCents(
  input: string,
  options: ParseMoneyOptions = {},
): MoneyParseResult {
  let text = input.trim();
  let negative = false;

  if (text.startsWith("-")) {
    negative = true;
    text = text.slice(1).trimStart();
  }
  const markers = currencyMarkers(options.currency, options.locale);
  let prefixed = false;
  if (CURRENCY_PREFIX.test(text)) {
    text = text.slice(2).trimStart();
    prefixed = true;
  } else {
    for (const marker of markers) {
      const rest = stripLeading(text, marker);
      if (rest === null) continue;
      text = rest;
      prefixed = true;
      break;
    }
  }
  if (prefixed && !negative && text.startsWith("-")) {
    negative = true;
    text = text.slice(1).trimStart();
  }
  if (!prefixed) {
    const amount = withoutCurrencySuffix(text);
    if (amount !== null) {
      text = amount;
    } else {
      for (const marker of markers) {
        const rest = stripTrailing(text, marker);
        if (rest === null || rest === "") continue;
        text = rest;
        break;
      }
    }
  }

  if (text === "") return fail(negative ? "malformed" : "empty");

  const split = splitAmount(text, separatorsOf(options.locale));
  if (typeof split === "string") return fail(split);

  const cents = Number(
    `${split.integer}${split.fraction.padEnd(2, "0")}`.replace(/^0+(?=\d)/, ""),
  );
  if (!Number.isSafeInteger(cents)) return fail("too_large");

  if (negative && cents !== 0) {
    return options.allowNegative === true
      ? { ok: true, cents: -cents }
      : fail("negative");
  }
  return { ok: true, cents };
}

export function formatCentsForEditing(cents: number, locale?: string): string {
  const { mark } = separatorsOf(locale);
  if (!Number.isSafeInteger(cents)) return `0${mark}00`;
  const digits = String(Math.abs(cents)).padStart(3, "0");
  const sign = cents < 0 ? "-" : "";
  return `${sign}${digits.slice(0, -2)}${mark}${digits.slice(-2)}`;
}
