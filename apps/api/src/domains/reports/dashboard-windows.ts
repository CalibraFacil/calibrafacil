import { startOfLabMonth } from "@calibra-facil/shared/calendar-date";
import { endOfLabDay } from "./lab-day";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The time windows the dashboard counts over. "This month" and "today" are the
 * laboratory's calendar (its zone, `timeZone`), not the server's: the API runs
 * in UTC, so reading them from the server clock would roll the month over, and
 * close "due today", hours before the laboratory's midnight.
 */
export function getDashboardWindows(now: Date, timeZone?: string) {
  return {
    startOfMonth: startOfLabMonth(now, timeZone),
    endOfToday: endOfLabDay(now, timeZone),
    thirtyDaysFromNow: new Date(now.getTime() + 30 * DAY_MS),
    sevenDaysFromNow: new Date(now.getTime() + 7 * DAY_MS),
    ninetyDaysAgo: new Date(now.getTime() - 90 * DAY_MS),
  };
}
