import {
  endOfLabDayOf,
  startOfLabDayOf,
} from "@calibra-facil/shared/calendar-date";

export function startOfLabDay(date: Date, timeZone?: string): Date {
  return startOfLabDayOf(date, timeZone);
}

export function endOfLabDay(date: Date, timeZone?: string): Date {
  return endOfLabDayOf(date, timeZone);
}
