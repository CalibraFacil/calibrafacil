import { translateUiText, uiText } from "./ui-text.js";
import { getDateOnlyDay, labTimeZone } from "./calendar-date.js";

const DEFAULT_LOCALE = "pt-BR";

let activeLocale = DEFAULT_LOCALE;

export function setFormatLocale(locale: string): void {
  activeLocale = locale;
}

export function formatLocale(): string {
  return activeLocale;
}

export function withFormatLocale<T>(
  locale: string,
  render: () => T extends PromiseLike<unknown> ? never : T,
): T {
  const previous = activeLocale;
  activeLocale = locale;
  try {
    const result = render();
    if (
      typeof result === "object" &&
      result !== null &&
      "then" in result &&
      typeof result.then === "function"
    ) {
      throw new Error("withFormatLocale takes a synchronous render");
    }
    return result;
  } finally {
    activeLocale = previous;
  }
}

export function decimalSeparator(locale: string = activeLocale): string {
  return numberFormat("decimal", { decimals: 1, grouping: false }, locale)
    .format(1.5)
    .charAt(1);
}

export function groupSeparator(locale: string = activeLocale): string {
  return (
    numberFormat("decimal", { decimals: 0, grouping: true }, locale)
      .formatToParts(1_000_000)
      .find((part) => part.type === "group")?.value ?? ""
  );
}

const EMPTY = "—";

type DateInput = Date | string | number | null | undefined;

const DATE_FIELDS = {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
} satisfies Intl.DateTimeFormatOptions;

const TIME_FIELDS = {
  hour: "2-digit",
  minute: "2-digit",
} satisfies Intl.DateTimeFormatOptions;

export type CalendarDateStyle =
  | "date"
  | "date-medium"
  | "date-medium-natural"
  | "date-long"
  | "date-long-natural"
  | "day-month"
  | "weekday-day-month"
  | "weekday"
  | "month-year"
  | "month-year-short"
  | "month";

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
  "date-long-natural": { day: "numeric", month: "long", year: "numeric" },
  "day-month": { day: "2-digit", month: "short" },
  "weekday-day-month": { weekday: "short", day: "2-digit", month: "short" },
  weekday: { weekday: "short" },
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
  empty?: string;
};

export type DateFormatOptions = FormatOptions & {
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

export function formatInstant(
  value: DateInput,
  style: InstantStyle = "date",
  options: DateFormatOptions = {},
): string {
  const date = toDate(value);
  if (!date) return options.empty ?? EMPTY;
  return dateTimeFormat(style, options.timeZone ?? labTimeZone()).format(date);
}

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
  return dateTimeFormat(style, "UTC").format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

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
  if (/^GMT(?:[+-]00:?00)?$/.test(name)) return "UTC";
  return name.replace(/^GMT/, "UTC").replace("-", "\u2212");
}

export type NumberOptions = {
  decimals?: number;
  minDecimals?: number;
  maxDecimals?: number;
  grouping?: boolean;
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

export function formatNumber(
  value: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(value)) return options.empty ?? EMPTY;
  return numberFormat("decimal", options).format(value);
}

export function formatPercent(
  fraction: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(fraction)) return options.empty ?? EMPTY;
  return numberFormat("percent", options).format(fraction);
}

export function formatPercentPoints(
  points: number | null | undefined,
  options: NumberOptions = {},
): string {
  if (!isFiniteNumber(points)) return options.empty ?? EMPTY;
  return `${numberFormat("decimal", options).format(points)}%`;
}

const listFormats = new Map<string, Intl.ListFormat>();

export function formatList(items: readonly string[]): string {
  const cached = listFormats.get(activeLocale);
  const format =
    cached ??
    new Intl.ListFormat(activeLocale, { type: "conjunction", style: "long" });
  if (!cached) listFormats.set(activeLocale, format);
  return format.format(items);
}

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

export const FALLBACK_CURRENCY = "BRL";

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

export function pluralize(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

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
