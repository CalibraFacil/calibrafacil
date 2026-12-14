import { startOfLabMonth } from "@calibra-facil/shared/calendar-date";
import { endOfLabDay } from "./lab-day";

const DAY_MS = 24 * 60 * 60 * 1000;

export function getDashboardWindows(now: Date, timeZone?: string) {
  return {
    startOfMonth: startOfLabMonth(now, timeZone),
    endOfToday: endOfLabDay(now, timeZone),
    thirtyDaysFromNow: new Date(now.getTime() + 30 * DAY_MS),
    sevenDaysFromNow: new Date(now.getTime() + 7 * DAY_MS),
    ninetyDaysAgo: new Date(now.getTime() - 90 * DAY_MS),
  };
}
