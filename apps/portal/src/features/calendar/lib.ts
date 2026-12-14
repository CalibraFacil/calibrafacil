import { format } from "date-fns";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";

import type { CalendarDueAsset } from "./queries";

export function dayKey(value: Date): string {
  return format(value, "yyyy-MM-dd");
}

export function groupDuesByDay(
  dues: Array<CalendarDueAsset>,
): Map<string, Array<CalendarDueAsset>> {
  const byDay = new Map<string, Array<CalendarDueAsset>>();
  for (const due of dues) {
    const date = new Date(due.nextCalibrationDate);
    if (Number.isNaN(date.getTime())) continue;
    const key = calendarDateKey(date);
    const bucket = byDay.get(key);
    if (bucket) {
      bucket.push(due);
    } else {
      byDay.set(key, [due]);
    }
  }
  return byDay;
}

export function parseMonthParam(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value)) return null;
  const [year, month] = value.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

export function toMonthParam(value: Date): string {
  return format(value, "yyyy-MM");
}
