import type { ReportPeriod } from "@calibra-facil/contracts";
import { startOfLabMonth } from "@calibra-facil/shared/calendar-date";

const DAY_MS = 24 * 60 * 60 * 1000;

export function resolvePeriodRange(
  period: ReportPeriod,
  now = new Date(),
  timeZone?: string,
) {
  if (period === "month") {
    return { period, startDate: startOfLabMonth(now, timeZone), endDate: now };
  }

  const days = period === "7d" ? 7 : period === "30d" ? 30 : 90;
  return {
    period,
    startDate: new Date(now.getTime() - days * DAY_MS),
    endDate: now,
  };
}
