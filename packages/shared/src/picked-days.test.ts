import { afterEach, describe, expect, it } from "vitest";

import {
  calendarDateFromInput,
  calendarDateFromKey,
  isCalendarDatePast,
  isCalendarDayKey,
  labDayBound,
  pickedDayToCalendarDayKey,
  startOfLabDay,
} from "./calendar-date";
import { formatCalendarDate } from "./format";

/**
 * A day a person picks (a due date, a validity, a calibration day) travels and
 * is stored as that calendar day, in every laboratory zone: the picker's local
 * midnight never becomes "the day before" east of UTC−3, and "overdue" flips
 * at the laboratory's own midnight.
 */

const ZONES = [
  "America/Sao_Paulo",
  "America/Toronto", // Montreal
  "UTC",
  "Europe/Lisbon",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Pacific/Auckland",
] as const;

const PICKED = "2026-10-15";

const originalTz = process.env.TZ;

afterEach(() => {
  process.env.TZ = originalTz;
});

describe.each(ZONES)("a day picked in %s", (zone) => {
  it("travels as the day itself, whatever the browser's zone", () => {
    // The browser runs in the laboratory's zone; the picker hands over local
    // midnight of the chosen day.
    process.env.TZ = zone;
    const picked = new Date(2026, 9, 15);
    expect(pickedDayToCalendarDayKey(picked)).toBe(PICKED);
    expect(isCalendarDayKey(pickedDayToCalendarDayKey(picked))).toBe(true);
    // What `toISOString()` sent before: east of UTC, the day before.
    const east = ["Europe/Berlin", "Asia/Kolkata", "Pacific/Auckland"];
    if (east.includes(zone)) {
      expect(picked.toISOString().slice(0, 10)).toBe("2026-10-14");
    }
  });

  it("is stored as that calendar day and shown as it", () => {
    const stored = calendarDateFromInput(PICKED, zone);
    expect(stored?.toISOString()).toBe("2026-10-15T00:00:00.000Z");
    expect(formatCalendarDate(stored, "date", { timeZone: zone })).toBe(
      "15/10/2026",
    );
  });

  it("an older client's local midnight or local noon names the same day", () => {
    const midnight = startOfLabDay(2026, 10, 15, zone);
    const noon = new Date(midnight.getTime() + 12 * 3_600_000);
    expect(calendarDateFromInput(midnight.toISOString(), zone)).toEqual(
      calendarDateFromKey(PICKED),
    );
    expect(calendarDateFromInput(noon, zone)).toEqual(
      calendarDateFromKey(PICKED),
    );
  });

  it("is overdue only from the laboratory's midnight after it", () => {
    const due = calendarDateFromInput(PICKED, zone);
    if (!due) throw new Error("no day");
    const nextMidnight = startOfLabDay(2026, 10, 16, zone);
    const lastMinute = new Date(nextMidnight.getTime() - 60_000);
    expect(isCalendarDatePast(due, lastMinute, zone)).toBe(false);
    expect(isCalendarDatePast(due, nextMidnight, zone)).toBe(true);
  });

  it("bounds a window at the laboratory day's first and last instant", () => {
    const start = labDayBound(PICKED, "start", zone);
    const end = labDayBound(PICKED, "end", zone);
    expect(start).toEqual(startOfLabDay(2026, 10, 15, zone));
    expect(end?.getTime()).toBe(
      startOfLabDay(2026, 10, 16, zone).getTime() - 1,
    );
  });
});

describe("the wire format", () => {
  it("accepts only real calendar days as day keys", () => {
    expect(isCalendarDayKey("2026-10-15")).toBe(true);
    expect(isCalendarDayKey("2026-02-30")).toBe(false);
    expect(isCalendarDayKey("2026-10-15T00:00:00.000Z")).toBe(false);
    expect(isCalendarDayKey(20261015)).toBe(false);
  });

  it("reads nothing from an absent or unreadable value", () => {
    expect(calendarDateFromInput(null, "UTC")).toBeNull();
    expect(calendarDateFromInput("", "UTC")).toBeNull();
    expect(calendarDateFromInput("not a date", "UTC")).toBeNull();
    expect(pickedDayToCalendarDayKey(undefined)).toBeUndefined();
  });
});
