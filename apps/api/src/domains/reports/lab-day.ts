import {
  endOfLabDayOf,
  startOfLabDayOf,
} from "@calibra-facil/shared/calendar-date";

export function startOfLabDay(date: Date, timeZone?: string): Date {
  return startOfLabDayOf(date, timeZone);
}

/** The last millisecond of the laboratory's calendar day of `date`. */
export function endOfLabDay(date: Date, timeZone?: string): Date {
  return endOfLabDayOf(date, timeZone);
}
