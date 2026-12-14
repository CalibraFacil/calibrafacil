export const DEFAULT_LAB_TIME_ZONE = "America/Sao_Paulo";

export const LAB_TIME_ZONE: typeof DEFAULT_LAB_TIME_ZONE = "America/Sao_Paulo";

const TIME_ZONE_PATTERN = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+)*$/;

let supportedZones: ReadonlySet<string> | null = null;

function runtimeTimeZones(): ReadonlySet<string> {
  if (supportedZones) return supportedZones;
  const zones = new Set<string>(
    typeof Intl.supportedValuesOf === "function"
      ? Intl.supportedValuesOf("timeZone")
      : [],
  );
  zones.add("UTC");
  supportedZones = zones;
  return zones;
}

export function supportedTimeZones(): string[] {
  return [...runtimeTimeZones()].sort();
}

export function isSupportedTimeZone(zone: unknown): zone is string {
  if (typeof zone !== "string" || !TIME_ZONE_PATTERN.test(zone)) return false;
  const zones = runtimeTimeZones();
  if (zones.has(zone)) return true;
  try {
    const resolved = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
    }).resolvedOptions().timeZone;
    return zones.has(resolved);
  } catch {
    return false;
  }
}

export function resolveLabTimeZone(zone: string | null | undefined): string {
  return isSupportedTimeZone(zone) ? zone : DEFAULT_LAB_TIME_ZONE;
}

let activeLabTimeZone = DEFAULT_LAB_TIME_ZONE;

export function setLabTimeZone(zone: string | null | undefined): void {
  activeLabTimeZone = resolveLabTimeZone(zone);
}

export function labTimeZone(): string {
  return activeLabTimeZone;
}

const labDayParts = new Map<string, Intl.DateTimeFormat>();

function labDayPartsIn(timeZone: string): Intl.DateTimeFormat {
  const cached = labDayParts.get(timeZone);
  if (cached) return cached;
  const created = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone,
  });
  labDayParts.set(timeZone, created);
  return created;
}

const MS_PER_DAY = 86_400_000;
const QUARTER_HOUR_MS = 15 * 60_000;

function dayKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * The laboratory's wall clock at an instant, as numbers (hours 0-23): the one
 * place a moment is split into the laboratory's day and time of day.
 */
export function getLabClock(date: Date, timeZone: string = activeLabTimeZone) {
  const parts = Object.fromEntries(
    labDayPartsIn(timeZone)
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/**
 * The laboratory's calendar day of a moment, as numbers. For anything that is
 * named after the day (a certificate number's year/month/day, the sequence it
 * resets on) and so must not depend on the server's zone.
 */
export function getLabCalendarDay(
  value: Date,
  timeZone: string = activeLabTimeZone,
): {
  year: number;
  month: number;
  day: number;
} {
  const { year, month, day } = getLabClock(value, timeZone);
  return { year, month, day };
}

export function labCalendarDayKey(
  instant: Date,
  timeZone: string = activeLabTimeZone,
): string {
  const { year, month, day } = getLabCalendarDay(instant, timeZone);
  return dayKey(year, month, day);
}

/** The instant the laboratory's calendar month of `date` began. */
export function startOfLabMonth(
  date: Date,
  timeZone: string = activeLabTimeZone,
): Date {
  const { year, month } = getLabClock(date, timeZone);
  return startOfLabDay(year, month, 1, timeZone);
}

export function startOfLabDay(
  year: number,
  month: number,
  day: number,
  timeZone: string = activeLabTimeZone,
): Date {
  const key = dayKey(year, month, day);
  const wallClockAsUtc = Date.UTC(year, month - 1, day);
  let instant = wallClockAsUtc;
  for (let pass = 0; pass < 2; pass += 1) {
    const read = getLabClock(new Date(instant), timeZone);
    const readAsUtc = Date.UTC(
      read.year,
      read.month - 1,
      read.day,
      read.hour,
      read.minute,
      read.second,
    );
    instant = wallClockAsUtc - (readAsUtc - instant);
  }
  const dayOf = (at: number) => labCalendarDayKey(new Date(at), timeZone);
  for (let step = 0; step < 200 && dayOf(instant) < key; step += 1) {
    instant += QUARTER_HOUR_MS;
  }
  for (
    let step = 0;
    step < 200 && dayOf(instant - QUARTER_HOUR_MS) === key;
    step += 1
  ) {
    instant -= QUARTER_HOUR_MS;
  }
  return new Date(instant);
}

export function endOfLabDayOf(
  instant: Date,
  timeZone: string = activeLabTimeZone,
): Date {
  const { year, month, day } = getLabCalendarDay(instant, timeZone);
  const next = new Date(Date.UTC(year, month - 1, day + 1));
  return new Date(
    startOfLabDay(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
      timeZone,
    ).getTime() - 1,
  );
}

export function startOfLabDayOf(
  instant: Date,
  timeZone: string = activeLabTimeZone,
): Date {
  const { year, month, day } = getLabCalendarDay(instant, timeZone);
  return startOfLabDay(year, month, day, timeZone);
}

function isUtcMidnight(date: Date): boolean {
  return (
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0
  );
}

export function getDateOnlyDay(
  value: Date,
  timeZone: string = activeLabTimeZone,
): {
  year: number;
  month: number;
  day: number;
} {
  if (isUtcMidnight(value)) {
    return {
      year: value.getUTCFullYear(),
      month: value.getUTCMonth() + 1,
      day: value.getUTCDate(),
    };
  }
  return getLabCalendarDay(value, timeZone);
}

/**
 * The calendar day a stored calendar-date value names, as "2026-10-15": the
 * UTC day for an exact-UTC-midnight value, the laboratory day for any other
 * instant. See {@link getDateOnlyDay}.
 */
export function calendarDateKey(
  value: Date,
  timeZone: string = activeLabTimeZone,
): string {
  const { year, month, day } = getDateOnlyDay(value, timeZone);
  return dayKey(year, month, day);
}

const DAY_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})/;

/**
 * The in-memory form of a calendar date: UTC midnight of `key`
 * ("2026-10-15" or an ISO string starting with it). Null when `key` does not
 * start with a real calendar day.
 */
export function calendarDateFromKey(key: string): Date | null {
  const match = DAY_KEY_PATTERN.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

function calendarDateOf(value: Date, timeZone: string): Date {
  const day = calendarDateFromKey(calendarDateKey(value, timeZone));
  if (!day) throw new RangeError("Invalid date");
  return day;
}

const CALENDAR_DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isCalendarDayKey(value: unknown): value is string {
  return (
    typeof value === "string" &&
    CALENDAR_DAY_KEY.test(value) &&
    calendarDateFromKey(value) !== null
  );
}

export function calendarDateFromInput(
  value: string | Date | null | undefined,
  timeZone: string = activeLabTimeZone,
): Date | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (CALENDAR_DAY_KEY.test(trimmed)) return calendarDateFromKey(trimmed);
    const instant = new Date(trimmed);
    return Number.isNaN(instant.getTime())
      ? null
      : calendarDateOf(instant, timeZone);
  }
  return Number.isNaN(value.getTime()) ? null : calendarDateOf(value, timeZone);
}

export function labDayBound(
  value: string | Date | null | undefined,
  bound: "start" | "end",
  timeZone: string = activeLabTimeZone,
): Date | null {
  const day = calendarDateFromInput(value, timeZone);
  if (!day) return null;
  if (bound === "start") {
    return startOfLabDay(
      day.getUTCFullYear(),
      day.getUTCMonth() + 1,
      day.getUTCDate(),
      timeZone,
    );
  }
  const next = new Date(day.getTime() + MS_PER_DAY);
  return new Date(
    startOfLabDay(
      next.getUTCFullYear(),
      next.getUTCMonth() + 1,
      next.getUTCDate(),
      timeZone,
    ).getTime() - 1,
  );
}

export function pickedDayToCalendarDayKey(
  value: Date | null | undefined,
): string | undefined {
  if (!value || Number.isNaN(value.getTime())) return undefined;
  return dayKey(value.getFullYear(), value.getMonth() + 1, value.getDate());
}

export function toCalendarDate(
  value: Date,
  timeZone: string = activeLabTimeZone,
): Date {
  return calendarDateOf(value, timeZone);
}

export function timeZoneSqlLiteral(timeZone: string): string {
  if (!isSupportedTimeZone(timeZone)) {
    throw new RangeError(`Unsupported time zone: ${String(timeZone)}`);
  }
  return `'${timeZone}'`;
}

export function labTodaySql(timeZone: string): string {
  return `(now() AT TIME ZONE ${timeZoneSqlLiteral(timeZone)})::date`;
}

export const LAB_TODAY_SQL = labTodaySql(DEFAULT_LAB_TIME_ZONE);

/** Today in the laboratory, as a calendar date (UTC midnight of its day). */
export function labToday(
  now: Date = new Date(),
  timeZone: string = activeLabTimeZone,
): Date {
  const today = calendarDateFromKey(labCalendarDayKey(now, timeZone));
  if (!today) throw new RangeError("Invalid date");
  return today;
}

export function addCalendarDays(
  date: Date,
  days: number,
  timeZone: string = activeLabTimeZone,
): Date {
  return new Date(calendarDateOf(date, timeZone).getTime() + days * MS_PER_DAY);
}

/**
 * Whole calendar days from today's laboratory day (the day of `now`) to the day
 * the calendar date `value` names: 0 on the day itself, negative once it is
 * past. The one way to ask "is it overdue / expired / due soon".
 */
export function labDaysUntil(
  value: Date,
  now: Date = new Date(),
  timeZone: string = activeLabTimeZone,
): number {
  return calendarDaysBetween(labToday(now, timeZone), value, timeZone);
}

/**
 * The calendar date `businessDays` weekdays after the laboratory's day of
 * `start` (Saturdays and Sundays do not count): a turnaround due date.
 */
export function addLabBusinessDays(
  start: Date,
  businessDays: number,
  timeZone: string = activeLabTimeZone,
): Date {
  let day = labToday(start, timeZone);
  let remaining = businessDays;
  while (remaining > 0) {
    day = addCalendarDays(day, 1, timeZone);
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) remaining -= 1;
  }
  return day;
}

/**
 * Whole laboratory days from the day an INSTANT fell on (a completion, a
 * sending, a status change) to today's laboratory day: 0 on the same day, 1
 * the day after. For calendar dates (a due date, an issue date) use
 * `-labDaysUntil` instead: it reads them by the day they name.
 */
export function labDaysSince(
  instant: Date,
  now: Date = new Date(),
  timeZone: string = activeLabTimeZone,
): number {
  const day = calendarDateFromKey(labCalendarDayKey(instant, timeZone));
  if (!day) throw new RangeError("Invalid date");
  return calendarDaysBetween(day, labToday(now, timeZone), timeZone);
}

/**
 * Whether the day `value` names is before today's laboratory day: a due date
 * or a validity that is over. The day itself is NOT past (a standard valid
 * through D is still valid on D, a bill due on D is not yet overdue on D).
 */
export function isCalendarDatePast(
  value: Date,
  now: Date = new Date(),
  timeZone: string = activeLabTimeZone,
): boolean {
  return labDaysUntil(value, now, timeZone) < 0;
}

/**
 * Whole calendar days from `from`'s day to `to`'s day (negative when `to` is
 * earlier). Both are calendar-date values.
 */
export function calendarDaysBetween(
  from: Date,
  to: Date,
  timeZone: string = activeLabTimeZone,
): number {
  return Math.round(
    (calendarDateOf(to, timeZone).getTime() -
      calendarDateOf(from, timeZone).getTime()) /
      MS_PER_DAY,
  );
}

// ---------------------------------------------------------------------------
// Date-input helpers (`<input type="date">` / date pickers), shared by the lab
// app and the portal.
// ---------------------------------------------------------------------------

const DATE_INPUT_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Today's laboratory day as a `<input type="date">` value. */
export function todayDateInputValue(
  now: Date = new Date(),
  timeZone: string = activeLabTimeZone,
): string {
  return labCalendarDayKey(now, timeZone);
}

/**
 * A typed day ("2026-05-20") as the instant of local noon that day. Noon keeps
 * the day stable when the instant is read back in the browser's zone or in
 * UTC (15:00Z in Sao Paulo), where midnight would slip to the day before.
 * Returns null for anything that is not a real calendar day.
 */
export function dateInputToNoonIso(value: string): string | null {
  const trimmed = value.trim();
  if (!DATE_INPUT_PATTERN.test(trimmed)) return null;
  const date = new Date(`${trimmed}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * The inverse of {@link dateInputToNoonIso}: an instant as the day the user
 * sees for it (the browser's calendar day, which is what the screens render
 * dates with). Empty for a missing or unparseable value.
 */
export function instantToDateInputValue(
  value: string | Date | null | undefined,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return dayKey(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

/**
 * A stored calendar-date value (a standard's calibration date, a due date, a
 * visit day: typed in a date field, saved at UTC midnight) as the day it names,
 * for a `<input type="date">`. {@link instantToDateInputValue} would read it in
 * the browser's zone and give the day before.
 */
export function dateOnlyToInputValue(
  value: string | Date | null | undefined,
  timeZone: string = activeLabTimeZone,
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return calendarDateKey(date, timeZone);
}

/**
 * A stored calendar-date value as the LOCAL date a date picker should show:
 * local midnight of the day it names. `new Date(value)` would be UTC midnight,
 * which a picker in Brazil shows as the day before (and saves back as that
 * day). Undefined for a missing or unreadable value.
 */
export function dateOnlyToLocalDate(
  value: string | Date | null | undefined,
  timeZone: string = activeLabTimeZone,
): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  const { year, month, day } = getDateOnlyDay(date, timeZone);
  return new Date(year, month - 1, day);
}

/**
 * Whole calendar days from `today`'s laboratory day to the day a stored
 * calendar-date value names (negative when past): the due-today /
 * expired-yesterday counts.
 */
export function dateOnlyDaysBetween(
  today: Date,
  value: Date,
  timeZone: string = activeLabTimeZone,
): number {
  const from = getLabCalendarDay(today, timeZone);
  const to = getDateOnlyDay(value, timeZone);
  return Math.round(
    (Date.UTC(to.year, to.month - 1, to.day) -
      Date.UTC(from.year, from.month - 1, from.day)) /
      MS_PER_DAY,
  );
}
