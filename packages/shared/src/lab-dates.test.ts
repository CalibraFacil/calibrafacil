import { describe, expect, it } from "vitest";

import {
  calendarDateKey,
  getDateOnlyDay,
  getLabCalendarDay,
  labCalendarDayKey,
  startOfLabMonth,
} from "./calendar-date";
import { formatCalendarDate, formatInstant } from "./format";

const LATE_EVENING = "2026-10-03T01:30:00.000Z";

describe("laboratory dates", () => {
  it("shows a moment in the laboratory's time zone", () => {
    expect(formatInstant(LATE_EVENING, "date-time")).toBe("02/10/2026, 22:30");
    expect(formatInstant(new Date(LATE_EVENING))).toBe("02/10/2026");
  });

  it("keeps a calendar date stored at UTC midnight on its own day", () => {
    const calibrationDate = "2026-10-15T00:00:00.000Z";

    expect(formatCalendarDate(calibrationDate)).toBe("15/10/2026");
    expect(formatInstant(calibrationDate)).toBe("14/10/2026");
  });

  it("falls back for a missing or invalid value", () => {
    expect(formatInstant(null)).toBe("—");
    expect(formatInstant(undefined, "date-time", { empty: "-" })).toBe("-");
    expect(formatCalendarDate("not a date")).toBe("—");
  });

  it("names the laboratory's calendar day of a moment, whatever the server's zone", () => {
    expect(getLabCalendarDay(new Date("2026-01-01T01:30:00.000Z"))).toEqual({
      year: 2025,
      month: 12,
      day: 31,
    });
    expect(getLabCalendarDay(new Date("2026-01-01T03:00:00.000Z"))).toEqual({
      year: 2026,
      month: 1,
      day: 1,
    });
  });

  describe("date-only values", () => {
    it("reads exact UTC midnight as the day it names, and any other instant in the laboratory's zone", () => {
      expect(formatCalendarDate("2026-10-15T00:00:00.000Z")).toBe("15/10/2026");
      expect(formatCalendarDate("2026-10-15T15:00:00.000Z")).toBe("15/10/2026");
      expect(formatCalendarDate("2026-10-16T01:30:00.000Z")).toBe("15/10/2026");
      expect(calendarDateKey(new Date("2026-10-15T00:00:00.000Z"))).toBe(
        "2026-10-15",
      );
      expect(getDateOnlyDay(new Date("2026-01-01T00:00:00.000Z"))).toEqual({
        year: 2026,
        month: 1,
        day: 1,
      });
    });

    it("formats in the requested shape and falls back for a missing value", () => {
      expect(formatCalendarDate("2026-10-15T00:00:00.000Z", "date-long")).toBe(
        "15 de outubro de 2026",
      );
      expect(formatCalendarDate(null)).toBe("—");
      expect(formatCalendarDate("nope", "date", { empty: "Sem data" })).toBe(
        "Sem data",
      );
    });
  });

  it("names the laboratory's calendar day of a moment as YYYY-MM-DD", () => {
    expect(labCalendarDayKey(new Date(LATE_EVENING))).toBe("2026-10-02");
    expect(labCalendarDayKey(new Date("2026-10-03T03:00:00.000Z"))).toBe(
      "2026-10-03",
    );
  });

  it("starts the month at midnight in the laboratory, not at UTC midnight", () => {
    expect(startOfLabMonth(new Date("2026-06-01T01:30:00.000Z"))).toEqual(
      new Date("2026-05-01T03:00:00.000Z"),
    );
    expect(startOfLabMonth(new Date("2026-05-20T15:00:00.000Z"))).toEqual(
      new Date("2026-05-01T03:00:00.000Z"),
    );
  });
});
