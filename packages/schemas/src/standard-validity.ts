export {
  isCalendarDatePast,
  labDaysUntil,
} from "@calibra-facil/shared/calendar-date";

import {
  calendarDateFromKey,
  calendarDateKey,
  calendarDaysBetween,
  labCalendarDayKey,
  labToday,
} from "@calibra-facil/shared/calendar-date";

function readValidityDay(value: Date | string): Date | null {
  const date =
    value instanceof Date
      ? value
      : /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? calendarDateFromKey(value)
        : new Date(value);
  return date === null || Number.isNaN(date.getTime()) ? null : date;
}

export function isStandardValidOn(
  nextCalibrationDate: Date | string,
  performedAt: Date,
  timeZone?: string,
): boolean {
  const validThrough = readValidityDay(nextCalibrationDate);
  if (!validThrough || Number.isNaN(performedAt.getTime())) return false;
  return (
    labCalendarDayKey(performedAt, timeZone) <=
    calendarDateKey(validThrough, timeZone)
  );
}

export function standardDaysUntilExpiry(
  nextCalibrationDate: Date | string,
  now: Date = new Date(),
  timeZone?: string,
): number | null {
  const validThrough = readValidityDay(nextCalibrationDate);
  if (!validThrough) return null;
  return calendarDaysBetween(labToday(now, timeZone), validThrough, timeZone);
}

export function isCalibrationValidOn(
  calibration: {
    calibrationDate: Date | string | null;
    nextCalibrationDate: Date | string;
  },
  performedAt: Date,
  timeZone?: string,
): boolean {
  if (
    !isStandardValidOn(calibration.nextCalibrationDate, performedAt, timeZone)
  ) {
    return false;
  }
  if (calibration.calibrationDate === null) return true;
  const from = readValidityDay(calibration.calibrationDate);
  if (!from) return false;
  return (
    calendarDateKey(from, timeZone) <= labCalendarDayKey(performedAt, timeZone)
  );
}
