import { labCalendarDayKey } from "./calendar-date";

export type PortalDigestFrequency = "DAILY" | "WEEKLY";

export function portalDigestFrequenciesFor(
  now: Date,
  timeZone: string,
): PortalDigestFrequency[] {
  const localDay = new Date(`${labCalendarDayKey(now, timeZone)}T00:00:00Z`);
  return localDay.getUTCDay() === 1 ? ["DAILY", "WEEKLY"] : ["DAILY"];
}
