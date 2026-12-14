/**
 * Whether a reference standard may be used for a calibration performed at a
 * given moment. One definition for every place that checks it: the cloud's job
 * execution/submit, the desktop sync apply, the local server and the offline
 * local database, so the desktop cannot record what the cloud would refuse
 * (nor refuse what it would accept).
 *
 * A standard is valid THROUGH the calendar day its certificate names
 * (`nextCalibrationDate`, a date, not an instant). It is judged on the
 * laboratory's day of `performedAt` (in its zone, `timeZone`; the active zone
 * when absent): work done at 23:30 on
 * the last valid day is accepted, work done at 00:10 the next day is refused.
 * `performedAt` is when the work was done, never when it was synced or saved.
 */

// The laboratory-day helpers the offline packages (which do not depend on
// @calibra-facil/shared) compare calendar dates with.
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

/** A certificate day as a Date; a bare "2026-10-15" is that day, not an instant. */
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
  // "YYYY-MM-DD" keys order like the days they name.
  return (
    labCalendarDayKey(performedAt, timeZone) <=
    calendarDateKey(validThrough, timeZone)
  );
}

/**
 * Whole laboratory days from today (the day of `now`) to the last valid day of
 * a standard: 0 on that day, negative once it has expired. Null when the date
 * is unreadable.
 */
export function standardDaysUntilExpiry(
  nextCalibrationDate: Date | string,
  now: Date = new Date(),
  timeZone?: string,
): number | null {
  const validThrough = readValidityDay(nextCalibrationDate);
  if (!validThrough) return null;
  return calendarDaysBetween(labToday(now, timeZone), validThrough, timeZone);
}

/**
 * Whether a calibration certificate covered `performedAt`: the
 * work was done on or after the calibration day and on or before the last
 * valid day, in laboratory days. A certificate issued after the work does not
 * make it valid.
 */
export function isCalibrationValidOn(
  calibration: {
    /**
     * Null when the start of the certificate is not known to bound it: a
     * certificate carried over by the history backfill may have replaced an
     * earlier one that was overwritten before the history existed.
     */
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
