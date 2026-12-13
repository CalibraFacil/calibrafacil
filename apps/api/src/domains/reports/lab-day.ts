import {
  endOfLabDayOf,
  startOfLabDayOf,
} from "@calibra-facil/shared/calendar-date";

/**
 * The instant the laboratory's calendar day of `date` began, in the
 * laboratory's zone (`timeZone`; the default zone when absent). The server
 * clock runs in UTC, so `setHours(0, 0, 0, 0)` would start the day three hours
 * into the previous evening in Sao Paulo.
 */
export function startOfLabDay(date: Date, timeZone?: string): Date {
  return startOfLabDayOf(date, timeZone);
}

/** The last millisecond of the laboratory's calendar day of `date`. */
export function endOfLabDay(date: Date, timeZone?: string): Date {
  return endOfLabDayOf(date, timeZone);
}
