/**
 * The one formatting layer for dates, times, money and numbers.
 *
 * Every screen, email, PDF and notification formats through these functions, so
 * a value reads the same everywhere and never depends on the zone of the
 * process that renders it (a browser anywhere, a server on UTC):
 *
 * - {@link formatInstant}: a MOMENT (created, sent, approved, last used). Shown
 *   in the laboratory's zone, America/Sao_Paulo, named explicitly.
 * - {@link formatCalendarDate}: a DAY a value names (a due date, an
 *   accreditation bound, a calibration date). Postgres `date` columns arrive at
 *   UTC midnight, which read in Sao Paulo is the evening before; the day is
 *   chosen by `getDateOnlyDay` (calendar-date.ts): exact UTC midnight names its
 *   UTC day, any other instant names its Sao Paulo day.
 * - {@link formatMoney}: integer cents in a record's currency (ISO 4217 code,
 *   see currency.ts); {@link formatMoneyBRL} is the BRL shorthand.
 * - {@link formatNumber} / {@link formatPercent}: decimals, grouping, percent.
 *
 * This module (and its tests) is the only place that may construct
 * `Intl.DateTimeFormat` / `Intl.NumberFormat` or call `toLocale*String`; the
 * `calibra/no-raw-locale-formatting` lint rule enforces that. Formatters are
 * built once per shape and cached at module level.
 */
import { translateUiText, uiText } from "./ui-text.js";
import { LAB_TIME_ZONE, getDateOnlyDay } from "./calendar-date.js";

/**
 * The locale every formatter writes in. pt-BR unless a browser app activated
 * another (`@calibra-facil/i18n` calls {@link setFormatLocale}); the server
 * never does, so PDFs, e-mails and API text always read pt-BR.
 */
const DEFAULT_LOCALE = "pt-BR";

let activeLocale = DEFAULT_LOCALE;

/** Switches every formatter to `locale` (a BCP 47 tag the runtime supports). */
export function setFormatLocale(locale: string): void {
  activeLocale = locale;
}

/** The locale the formatters currently write in. */
export function formatLocale(): string {
  return activeLocale;
}

/**
 * The decimal separator of `locale` (the active one by default): "," in
 * pt-BR and fr-CA, "." in en.
 */
export function decimalSeparator(locale: string = activeLocale): string {
  return numberFormat("decimal", { decimals: 1, grouping: false }, locale)
    .format(1.5)
    .charAt(1);
}

/**
 * The thousands separator of `locale` (the active one by default): "." in
 * pt-BR, "," in en, a no-break space (U+00A0) in fr-CA.
 */
export function groupSeparator(locale: string = activeLocale): string {
  return (
    numberFormat("decimal", { decimals: 0, grouping: true }, locale)
      .formatToParts(1_000_000)
      .find((part) => part.type === "group")?.value ?? ""
  );
}

/** Rendered for an absent or unreadable value. */
const EMPTY = "—";

type DateInput = Date | string | number | null | undefined;

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const DATE_FIELDS = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
} satisfies Intl.DateTimeFormatOptions;

const TIME_FIELDS = {
  hour: "2-digit",
  minute: "2-digit",
} satisfies Intl.DateTimeFormatOptions;

/**
 * Styles that read a day (no time of day): valid for instants and for
 * calendar dates.
 *
 * - `date`: "02/10/2026"
 * - `date-medium`: "02 de out. de 2026"
 * - `date-medium-natural`: "2 de out. de 2026" (no zero-padded day)
 * - `date-long`: "02 de outubro de 2026"
 * - `day-month`: "02 de out."
 * - `weekday-day-month`: "sex., 02 de out."
 * - `month-year`: "outubro de 2026"
 * - `month-year-short`: "out. de 26"
 * - `month`: "out."
 */
export type CalendarDateStyle =
  | "date"
  | "date-medium"
  | "date-medium-natural"
  | "date-long"
  | "day-month"
  | "weekday-day-month"
  | "month-year"
  | "month-year-short"
  | "month";

/**
 * Styles for an instant: every {@link CalendarDateStyle} plus the ones that
 * carry a time of day.
 *
 * - `date-time`: "02/10/2026, 14:30"
 * - `date-time-medium`: "02 de out. de 2026, 14:30"
 * - `date-time-seconds`: "02/10/2026, 14:30:05" (tells apart two entries of the same minute)
 * - `time`: "14:30"
 */
export type InstantStyle =
  | CalendarDateStyle
  | "date-time"
  | "date-time-medium"
  | "date-time-seconds"
  | "time";

const STYLE_OPTIONS = {
  date: DATE_FIELDS,
  "date-medium": { day: "2-digit", month: "short", year: "numeric" },
  "date-medium-natural": { day: "numeric", month: "short", year: "numeric" },
  "date-long": { day: "2-digit", month: "long", year: "numeric" },
  "day-month": { day: "2-digit", month: "short" },
  "weekday-day-month": { weekday: "short", day: "2-digit", month: "short" },
  "month-year": { month: "long", year: "numeric" },
  "month-year-short": { month: "short", year: "2-digit" },
  month: { month: "short" },
  "date-time": { ...DATE_FIELDS, ...TIME_FIELDS },
  "date-time-medium": {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...TIME_FIELDS,
  },
  "date-time-seconds": { ...DATE_FIELDS, ...TIME_FIELDS, second: "2-digit" },
  time: TIME_FIELDS,
} satisfies Record<InstantStyle, Intl.DateTimeFormatOptions>;

export type FormatOptions = {
  /** Rendered for an absent or unreadable value. Defaults to "—". */
  empty?: string;
};

const dateTimeFormats = new Map<string, Intl.DateTimeFormat>();

function dateTimeFormat(
  style: InstantStyle,
  timeZone: string,
): Intl.DateTimeFormat {
  const key = `${activeLocale}|${style}|${timeZone}`;
  const cached = dateTimeFormats.get(key);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat(activeLocale, {
    ...STYLE_OPTIONS[style],
    timeZone,
  });
  dateTimeFormats.set(key, created);
  return created;
}

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

/**
 * A moment, in the laboratory's time zone (America/Sao_Paulo) whatever the zone
 * of the machine that renders it: `formatInstant(x, "date-time")` is
 * "02/10/2026, 14:30". Absent or unreadable values render as `options.empty`
 * ("—" by default).
 */
export function formatInstant(
  value: DateInput,
  style: InstantStyle = "date",
  options: FormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  return dateTimeFormat(style, LAB_TIME_ZONE).format(date);
}

/**
 * The day a stored calendar-date value names (a due date, an accreditation
 * bound, a calibration date), as text: `formatCalendarDate(x)` is "15/10/2026".
 * The day is `getDateOnlyDay`'s: an exact-UTC-midnight value names its UTC day,
 * any other instant its America/Sao_Paulo day, so it reads the same under any
 * process time zone. Absent or unreadable values render as `options.empty`.
 */
export function formatCalendarDate(
  value: DateInput,
  style: CalendarDateStyle = "date",
  options: FormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  const { year, month, day } = getDateOnlyDay(date);
  // Noon UTC of the named day, read in UTC: no zone can move it to another day.
  return dateTimeFormat(style, "UTC").format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

/**
 * A date a date PICKER hands over: a `Date` at local midnight of the day the
 * user chose, built from local fields (`new Date(y, m, d)`). Its day is the
 * local one, whatever the lab zone is.
 */
export function formatLocalDay(
  value: Date | null | undefined,
  style: CalendarDateStyle = "date",
  options: FormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  return dateTimeFormat(style, "UTC").format(
    new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12)),
  );
}

// ---------------------------------------------------------------------------
// Numbers
// ---------------------------------------------------------------------------

export type NumberOptions = {
  /** Exactly this many fraction digits (sets both min and max). */
  decimals?: number;
  /** At least this many fraction digits (with `maxDecimals`). */
  minDecimals?: number;
  /** At most this many fraction digits. */
  maxDecimals?: number;
  /** Thousands separators. Defaults to true; off for editable input values. */
  grouping?: boolean;
  /** Rendered for an absent or non-finite value. Defaults to "—". */
  empty?: string;
};

type FractionDigits = { min: number | undefined; max: number | undefined };

function fractionDigits(options: NumberOptions): FractionDigits {
  if (options.decimals !== undefined) {
    return { min: options.decimals, max: options.decimals };
  }
  return { min: options.minDecimals, max: options.maxDecimals };
}

const numberFormats = new Map<string, Intl.NumberFormat>();

function numberFormat(
  kind: "decimal" | "percent",
  options: NumberOptions,
  locale: string = activeLocale,
): Intl.NumberFormat {
  const { min, max } = fractionDigits(options);
  const grouping = options.grouping ?? true;
  const key = `${locale}|${kind}|${min ?? ""}|${max ?? ""}|${grouping}`;
  const cached = numberFormats.get(key);
  if (cached) return cached;
  const created = new Intl.NumberFormat(locale, {
    style: kind,
    useGrouping: grouping,
    // Intl rejects a minimum above the maximum; a lone `minDecimals` lifts the
    // maximum with it and a lone `maxDecimals` lowers the minimum with it.
    ...(min !== undefined
      ? {
          minimumFractionDigits: min,
          maximumFractionDigits:
            max ?? Math.max(min, kind === "percent" ? 0 : 3),
        }
      : max !== undefined
        ? { minimumFractionDigits: 0, maximumFractionDigits: max }
        : {}),
  });
  numberFormats.set(key, created);
  return created;
}

function isFiniteNumber(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * A plain number, pt-BR: `formatNumber(1234.5, { decimals: 2 })` is "1.234,50".
 * Without options, up to three fraction digits ("1.234,568").
 */
export function formatNumber(
  value: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(value)) return options.empty ?? EMPTY;
  return numberFormat("decimal", options).format(value);
}

/** A FRACTION as a percentage: `formatPercent(0.255, { decimals: 1 })` is "25,5%". */
export function formatPercent(
  fraction: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(fraction)) return options.empty ?? EMPTY;
  return numberFormat("percent", options).format(fraction);
}

/**
 * A value already in percent points as a percentage:
 * `formatPercentPoints(12.34, { maxDecimals: 1 })` is "12,3%".
 */
export function formatPercentPoints(
  points: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(points)) return options.empty ?? EMPTY;
  return `${numberFormat("decimal", options).format(points)}%`;
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

const currencyFormats = new Map<string, Intl.NumberFormat>();

/**
 * The currency formatter of the active locale. `currencyDisplay: "symbol"` is
 * deliberate: it is the one display that tells the dollars apart ("US$" and
 * "CA$" in pt-BR, "$" and "CA$" in en, "MX$", "CLP", "COP"), where
 * "narrowSymbol" prints a bare "$" for all of them. The laboratory's own
 * currency reads as the locale writes it: "R$ 1.234,56" in pt-BR, "R$1,234.56"
 * in en.
 *
 * `fraction` "always" forces two decimals: a currency Intl prints with none
 * (CLP, COP) still shows the cents an amount carries instead of rounding them
 * away.
 */
function currencyFormat(
  currency: string,
  fraction: "default" | "always" = "default",
  locale: string = activeLocale,
): Intl.NumberFormat {
  const key = `${locale}|${currency}|${fraction}`;
  const cached = currencyFormats.get(key);
  if (cached) return cached;
  const created = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "symbol",
    ...(fraction === "always"
      ? { minimumFractionDigits: 2, maximumFractionDigits: 2 }
      : {}),
  });
  currencyFormats.set(key, created);
  return created;
}

/** The currency the formatters assume when a caller names none. */
const FALLBACK_CURRENCY = "BRL";

/**
 * Integer cents in `currency` (an ISO 4217 code: the RECORD's, never assumed)
 * as currency text in the active locale: `formatMoney(123456, "CAD")` is
 * "CA$ 1.234,56" in pt-BR and "CA$1,234.56" in en. A negative amount is
 * "-R$ 1,00"; absent is zero unless `options.empty` names its text. An
 * empty currency reads as BRL, the currency of every record written before
 * the laboratory setting existed.
 */
export function formatMoney(
  cents: number | null | undefined,
  currency: string = FALLBACK_CURRENCY,
  options: FormatOptions = {},
): string {
  if (options.empty !== undefined && !isFiniteNumber(cents)) {
    return options.empty;
  }
  const amount = isFiniteNumber(cents) ? cents : 0;
  const code = currency || FALLBACK_CURRENCY;
  const standard = currencyFormat(code);
  const digits = standard.resolvedOptions().maximumFractionDigits ?? 2;
  // A whole-unit currency (CLP) whose amount carries cents shows them.
  const formatter =
    digits < 2 && Math.round(amount) % 100 !== 0
      ? currencyFormat(code, "always")
      : standard;
  return formatter.format(amount / 100);
}

/**
 * Integer cents as Brazilian reais: `formatMoneyBRL(123456)` is "R$ 1.234,56",
 * a negative amount is "-R$ 1,00", absent is "R$ 0,00" (override with
 * `options.empty`). For a record, prefer {@link formatMoney} with its currency.
 */
export function formatMoneyBRL(
  cents: number | null | undefined,
  options: FormatOptions = {},
): string {
  return formatMoney(cents, "BRL", options);
}

/**
 * The symbol `currency` is written with in `locale` (the active one by
 * default), for an input's addon: "R$" for BRL, "US$" (pt-BR) or "$" (en) for
 * USD, "CA$" for CAD, "€".
 */
export function currencySymbol(
  currency: string = FALLBACK_CURRENCY,
  locale: string = activeLocale,
): string {
  const parts = currencyFormat(
    currency || FALLBACK_CURRENCY,
    "default",
    locale,
  ).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? currency;
}

const currencyNames = new Map<string, Intl.DisplayNames>();

/**
 * The name of `currency` in the active locale: "Real brasileiro" /
 * "Brazilian Real", "Dólar canadense" / "Canadian Dollar". The code itself
 * when the runtime has no name for it.
 */
export function currencyName(currency: string): string {
  let names = currencyNames.get(activeLocale);
  if (!names) {
    names = new Intl.DisplayNames(activeLocale, { type: "currency" });
    currencyNames.set(activeLocale, names);
  }
  try {
    return names.of(currency) ?? currency;
  } catch {
    return currency;
  }
}

/** "1 ativo" / "3 ativos". */
export function pluralize(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * A file's size for a list row: whole kilobytes under 1 MB (never "0 KB"),
 * one decimal of megabytes above. "512 KB", "2.4 MB".
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * A service's list price in integer cents, in the service's currency:
 * "R$ 1.234,56", or "Sob consulta" when it has none. An empty currency reads
 * as BRL.
 */
export function formatPrice(
  priceInCents: number | null,
  currency: string,
): string {
  if (priceInCents === null) return translateUiText(uiText("Sob consulta"));
  return formatMoney(priceInCents, currency || FALLBACK_CURRENCY);
}
