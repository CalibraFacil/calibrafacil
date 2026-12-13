import {
  currencySymbol,
  decimalSeparator,
  formatLocale,
  groupSeparator,
} from "./format.js";
import { translateUiText, uiText, uiTextRecord } from "./ui-text.js";
/**
 * Money text <-> integer cents: the one parser for every typed amount.
 *
 * Pairs with `formatMoney` / `formatMoneyBRL` (format.ts): whatever those
 * print parses back to the same cents, and {@link formatCentsForEditing} is
 * the plain editable form of an amount.
 *
 * No floating point is involved: the text is split into an integer part and a
 * fraction part and joined as a digit string, so "0,29" is exactly 29 cents
 * (not `0.29 * 100 = 28.999...`).
 *
 * Accepted (after trimming whitespace, an optional "R$" prefix, or suffix as
 * fr-CA writes it, and an optional leading "-" that the caller must allow):
 *
 * - pt-BR: "1234", "1234,5", "1234,56", "1.234,56", "1.234.567,89".
 *   The decimal mark is the single comma; dots are thousands separators and
 *   must group exactly three digits ("1.234", never "12.34" or "1.2345").
 * - Unambiguous dot-decimal: "12.50", "12.5", "1234.56". A single dot
 *   followed by exactly one or two digits (and no comma) is a decimal point.
 *
 * Disambiguation of dots, in full:
 *
 * 1. A comma is present: it is the decimal mark (one comma, one or two digits
 *    after it); every dot before it must be a thousands separator. "1,234.56"
 *    is therefore an error, not 1234,56.
 * 2. No comma, exactly one dot followed by one or two digits: decimal point.
 * 3. No comma, dots in groups of exactly three digits after a leading group of
 *    one to three digits not starting with 0: thousands separators ("1.234"
 *    is 1234 reais, "1.234.567" is 1234567 reais).
 * 4. Anything else ("1.234.56", "1.", ".5", ",50", "0.500", "12.3456",
 *    "1 234", "abc") is an error. The parser never answers 0 for input it
 *    cannot read; only a blank string is reported as `empty`, so a caller can
 *    decide that "optional and blank" means "no amount".
 *
 * Those are the rules of a decimal-comma locale (pt-BR, the server's only
 * one). In a decimal-point locale (en, when the UI is in English) the same
 * rules apply with the two separators swapped: "1,234.56", "12,50" (a comma
 * and one or two digits can only be a decimal) and "1,234" (1234 reais) read as
 * the amounts they say; "1.234,56" is ambiguous. The currency stays as given.
 *
 * A decimal-comma locale that groups with a space (fr-CA: "1 234,56", with a
 * no-break or narrow no-break space as Intl writes it) reads the comma as the
 * mark and a space as the group, never a space as the mark ("12 50" is
 * ambiguous). A point there is the decimal only as "12.50" or "12.5" (one
 * point, one or two digits, nothing else); any other point is ambiguous.
 */

export type MoneyParseFailure =
  /** Blank input (nothing but whitespace and, at most, "R$"). */
  | "empty"
  /** Not a number: stray characters, a missing digit group, ",50", "1,". */
  | "malformed"
  /** Readable as two different amounts: "1.234.56", "1,234.56", "0.500". */
  | "ambiguous"
  /** A minus sign where the caller does not allow negative amounts. */
  | "negative"
  /** More than Number.MAX_SAFE_INTEGER cents. */
  | "too_large";

export type MoneyParseResult =
  | { ok: true; cents: number }
  | { ok: false; reason: MoneyParseFailure };

export type ParseMoneyOptions = {
  /** Accept a leading "-" ("-12,50", "-R$ 12,50"). Default false. */
  allowNegative?: boolean;
  /**
   * The locale whose separators the text is read with: the UI's active one
   * (`formatLocale()`) by default, pt-BR on the server. The currency is not
   * affected.
   */
  locale?: string;
  /**
   * The ISO 4217 code of the amount (the record's). Its symbol in `locale`
   * ("CA$", "US$" in pt-BR, "$" in en) and the code itself are read as a
   * prefix or a suffix, as "R$" always is. Without it, only "R$" is: a bare
   * "$" stays an error rather than a guess at which dollar.
   */
  currency?: string;
};

/**
 * Field-error copy (pt-BR) for each failure, read in the active locale: the
 * format example follows its separators ("1.234,56" in pt-BR, "1,234.56" in
 * en, "1 234,56" in fr-CA).
 */
export const MONEY_PARSE_FAILURE_MESSAGES: Record<MoneyParseFailure, string> =
  uiTextRecord({
    empty: uiText("Informe um valor"),
    malformed: uiText("Valor inválido. Use o formato 1.234,56"),
    ambiguous: uiText("Valor ambíguo. Use o formato 1.234,56"),
    negative: uiText("O valor não pode ser negativo"),
    too_large: uiText("Valor muito grande"),
  });

/** The format examples for a decimal-point locale (en). */
const POINT_DECIMAL_FORMAT_MESSAGES = {
  malformed: uiText("Valor inválido. Use o formato 1,234.56"),
  ambiguous: uiText("Valor ambíguo. Use o formato 1,234.56"),
} as const;

/** The format examples for a space-grouping locale (fr-CA). */
const SPACE_GROUPED_FORMAT_MESSAGES = {
  malformed: uiText("Valor inválido. Use o formato 1 234,56"),
  ambiguous: uiText("Valor ambíguo. Use o formato 1 234,56"),
} as const;

/**
 * The field error for `reason`, in the active locale, with the format example
 * written in the separators of `locale` (the active one by default).
 */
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

/**
 * The two separators of a locale: `mark` the decimal one, `group` thousands.
 * pt-BR is "," and "."; a decimal-point locale (en) swaps them, and every rule
 * below reads the same with the roles swapped ("1,234.56", "12,50" read as
 * "1.234,56" and "12.50" do in pt-BR).
 */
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

/** The spaces a space-grouping locale writes or a person types, as one. */
const SPACES = /[\u00a0\u2009\u202f]/g;
const POINT_DECIMAL_AMOUNT = /^\d+\.\d{1,2}$/;

const PLAIN_DIGITS = /^\d+$/;
const MARK_FRACTION = /^\d{1,2}$/;
const CURRENCY_PREFIX = /^R\$/i;
/**
 * fr-CA writes the symbol after the amount: "1 234,56 R$". A string check,
 * not a regex: `/\s*R\$$/` backtracks quadratically on a long run of spaces
 * that does not end in the symbol (CodeQL js/polynomial-redos).
 */
function withoutCurrencySuffix(text: string): string | null {
  if (!text.toUpperCase().endsWith("R$")) return null;
  return text.slice(0, -2).trimEnd();
}

/**
 * The currency markers `currency` may be typed with, longest first: its
 * symbol in `locale` and its ISO code ("CA$", "CAD"). "R$" is always read
 * (`CURRENCY_PREFIX`).
 */
function currencyMarkers(
  currency: string | undefined,
  locale: string | undefined,
): string[] {
  if (!currency) return [];
  const symbol = currencySymbol(currency, locale ?? formatLocale());
  return [...new Set([symbol, currency.toUpperCase()])]
    .filter((marker) => marker !== "" && !/^R\$$/i.test(marker))
    .sort((a, b) => b.length - a.length);
}

/** `text` without a leading `marker` (case-insensitive), or null. */
function stripLeading(text: string, marker: string): string | null {
  return text.toUpperCase().startsWith(marker.toUpperCase())
    ? text.slice(marker.length).trimStart()
    : null;
}

/** `text` without a trailing `marker` (case-insensitive), or null. */
function stripTrailing(text: string, marker: string): string | null {
  return text.toUpperCase().endsWith(marker.toUpperCase())
    ? text.slice(0, text.length - marker.length).trimEnd()
    : null;
}

function fail(reason: MoneyParseFailure): MoneyParseResult {
  return { ok: false, reason };
}

/** Integer digits of the amount text, or the reason they are unreadable. */
function splitAmount(
  text: string,
  { mark, group, thousandsGrouped }: Separators,
): { integer: string; fraction: string } | MoneyParseFailure {
  const body = group === " " ? text.replace(SPACES, " ") : text;
  if (group === " " && body.includes(".")) {
    // The point is no separator of a space-grouping locale: a decimal only
    // when nothing else is there ("12.50").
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
      // "1,234.56" in pt-BR (en-US) lands here too: the group after the mark.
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
  // A point or a comma with one or two digits after it can only be a decimal;
  // a space cannot ("12 50").
  if (groupCount === 1 && group !== " ") {
    const [integerText = "", fractionText = ""] = body.split(group);
    if (PLAIN_DIGITS.test(integerText) && MARK_FRACTION.test(fractionText)) {
      return { integer: integerText, fraction: fractionText };
    }
  }
  if (thousandsGrouped.test(body)) {
    return { integer: body.replaceAll(group, ""), fraction: "" };
  }
  // Digits and separators only, but not a decimal and not clean thousands.
  return /^[\d., ]+$/.test(body) && /^[\d.,]+$/.test(body.replaceAll(group, ""))
    ? "ambiguous"
    : "malformed";
}

function separatorsOf(locale: string | undefined): Separators {
  if (decimalSeparator(locale) === ".") return POINT_DECIMAL;
  return groupSeparator(locale) === "." ? COMMA_DECIMAL : SPACE_GROUPED;
}

/**
 * Typed money text to integer cents. See the module comment for the accepted
 * forms and the dot disambiguation rule.
 */
export function parseMoneyToCents(
  input: string,
  options: ParseMoneyOptions = {},
): MoneyParseResult {
  let text = input.trim();
  let negative = false;

  // The sign may come before or after the symbol: "-R$ 1,00" (what
  // `formatMoney` prints) or "R$ -1,00".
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
  // A trailing symbol or code ("12,50 CAD", "12,50 €"), never after a prefix.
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

/**
 * Integer cents as plain editable text in the separators of `locale` (the
 * active one by default): "1234,56" in pt-BR, "1234.56" in en (no symbol, no
 * thousands separators), exact for any safe integer. {@link parseMoneyToCents}
 * reads it back to the same cents. The grouped "R$ 1.234,56" display is
 * `formatMoney`'s job.
 */
export function formatCentsForEditing(cents: number, locale?: string): string {
  const { mark } = separatorsOf(locale);
  if (!Number.isSafeInteger(cents)) return `0${mark}00`;
  const digits = String(Math.abs(cents)).padStart(3, "0");
  const sign = cents < 0 ? "-" : "";
  return `${sign}${digits.slice(0, -2)}${mark}${digits.slice(-2)}`;
}
