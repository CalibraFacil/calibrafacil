import { translateUiText, uiText } from "./ui-text.js";
import { getDateOnlyDay, labTimeZone } from "./calendar-date.js";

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

export type DateFormatOptions = FormatOptions & {
  /**
   * The laboratory's IANA time zone. Defaults to the active one
   * (`setLabTimeZone`); a server rendering for a laboratory always passes it.
   */
  timeZone?: string;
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
 * A moment, in the laboratory's time zone (`options.timeZone`, else the active
 * one) whatever the zone of the machine that renders it:
 * `formatInstant(x, "date-time")` is "02/10/2026, 14:30". Absent or unreadable
 * values render as `options.empty` ("—" by default).
 */
export function formatInstant(
  value: DateInput,
  style: InstantStyle = "date",
  options: DateFormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  return dateTimeFormat(style, options.timeZone ?? labTimeZone()).format(date);
}

/**
 * The day a stored calendar-date value names (a due date, an accreditation
 * bound, a calibration date), as text: `formatCalendarDate(x)` is "15/10/2026".
 * The day is `getDateOnlyDay`'s: an exact-UTC-midnight value names its UTC day,
 * any other instant its day in the laboratory's zone (`options.timeZone`, else
 * the active one), so it reads the same under any process time zone. Absent or
 * unreadable values render as `options.empty`.
 */
export function formatCalendarDate(
  value: DateInput,
  style: CalendarDateStyle = "date",
  options: DateFormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  const { year, month, day } = getDateOnlyDay(
    date,
    options.timeZone ?? labTimeZone(),
  );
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

const offsetFormats = new Map<string, Intl.DateTimeFormat>();

/**
 * A time zone's offset from UTC at an instant, as "UTC-05:00" / "UTC+05:30" /
 * "UTC" (DST included: Montreal is UTC-05:00 in January, UTC-04:00 in July).
 */
export function formatTimeZoneOffset(
  timeZone: string,
  at: Date = new Date(),
): string {
  let format = offsetFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      timeZoneName: "longOffset",
    });
    offsetFormats.set(timeZone, format);
  }
  const name =
    format.formatToParts(at).find((part) => part.type === "timeZoneName")
      ?.value ?? "GMT";
  // "GMT-05:00" / "GMT" / "GMT+00:00" → "UTC−05:00" / "UTC" / "UTC", with a
  // real minus sign.
  if (/^GMT(?:[+-]00:?00)?$/.test(name)) return "UTC";
  return name.replace(/^GMT/, "UTC").replace("-", "\u2212");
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

const FALLBACK_CURRENCY = "BRL";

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
  const formatter =
    digits < 2 && Math.round(amount) % 100 !== 0
      ? currencyFormat(code, "always")
      : standard;
  return formatter.format(amount / 100);
}

export function formatMoneyBRL(
  cents: number | null | undefined,
  options: FormatOptions = {},
): string {
  return formatMoney(cents, "BRL", options);
}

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

export function formatPrice(
  priceInCents: number | null,
  currency: string,
): string {
  if (priceInCents === null) return translateUiText(uiText("Sob consulta"));
  return formatMoney(priceInCents, currency || FALLBACK_CURRENCY);
}
