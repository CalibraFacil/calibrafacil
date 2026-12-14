import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  addLabBusinessDays,
  calendarDateFromKey,
  calendarDateKey,
  calendarDaysBetween,
  isCalendarDatePast,
  labCalendarDayKey,
  labDaysSince,
  labDaysUntil,
  labToday,
} from "./calendar-date";

describe("addLabBusinessDays: a turnaround counted on the laboratory's calendar (REQ-CAL-003)", () => {
  it("starts from the laboratory's day, not the UTC one, at 23:30 on a Thursday", () => {
    const thursdayEvening = new Date("2026-10-16T02:30:00.000Z");
    expect(addLabBusinessDays(thursdayEvening, 1).toISOString()).toBe(
      "2026-10-16T00:00:00.000Z",
    );
    expect(addLabBusinessDays(thursdayEvening, 2).toISOString()).toBe(
      "2026-10-19T00:00:00.000Z",
    );
  });

  it("skips weekends and returns the due day as a calendar date", () => {
    const fridayNoon = new Date("2026-10-16T15:00:00.000Z");
    expect(addLabBusinessDays(fridayNoon, 1).toISOString()).toBe(
      "2026-10-19T00:00:00.000Z",
    );
    expect(addLabBusinessDays(fridayNoon, 0).toISOString()).toBe(
      "2026-10-16T00:00:00.000Z",
    );
  });
});

describe("labDaysSince: the laboratory days since an instant (REQ-CAL-003)", () => {
  it("counts the day an instant fell on in Sao Paulo, not in UTC", () => {
    const evening = new Date("2026-10-15T01:00:00.000Z");
    expect(labDaysSince(evening, new Date("2026-10-15T15:00:00.000Z"))).toBe(1);
    expect(labDaysSince(evening, new Date("2026-10-15T02:30:00.000Z"))).toBe(0);
    expect(
      labDaysSince(
        new Date("2026-10-15T00:00:00.000Z"),
        new Date("2026-10-16T15:00:00.000Z"),
      ),
    ).toBe(2);
  });
});

describe("overdue and expiry are judged by laboratory days (REQ-CAL-003)", () => {
  const due = new Date("2026-10-15T00:00:00.000Z");

  it("is not past on the day itself, including 21:00-24:00 in Sao Paulo", () => {
    const lateEvening = new Date("2026-10-16T02:30:00.000Z");
    expect(isCalendarDatePast(due, lateEvening)).toBe(false);
    expect(labDaysUntil(due, lateEvening)).toBe(0);
    expect(isCalendarDatePast(due, new Date("2026-10-15T00:30:00.000Z"))).toBe(
      false,
    );
    expect(labDaysUntil(due, new Date("2026-10-15T00:30:00.000Z"))).toBe(1);
  });

  it("is past from 00:00 of the next day in Sao Paulo", () => {
    const justAfterMidnight = new Date("2026-10-16T03:10:00.000Z");
    expect(isCalendarDatePast(due, justAfterMidnight)).toBe(true);
    expect(labDaysUntil(due, justAfterMidnight)).toBe(-1);
  });

  it("reads a value stored at local noon by the day it names", () => {
    const noon = new Date("2026-10-15T15:00:00.000Z");
    expect(isCalendarDatePast(noon, new Date("2026-10-16T02:30:00.000Z"))).toBe(
      false,
    );
    expect(isCalendarDatePast(noon, new Date("2026-10-16T03:10:00.000Z"))).toBe(
      true,
    );
  });
});

describe("calendar dates (REQ-CAL-001, REQ-CAL-003)", () => {
  it("names the UTC day of an exact-UTC-midnight value", () => {
    expect(calendarDateKey(new Date("2026-10-15T00:00:00.000Z"))).toBe(
      "2026-10-15",
    );
  });

  it("names the Sao Paulo day of any other instant", () => {
    expect(calendarDateKey(new Date("2026-10-15T02:59:59.999Z"))).toBe(
      "2026-10-14",
    );
    expect(calendarDateKey(new Date("2026-10-15T03:00:00.000Z"))).toBe(
      "2026-10-15",
    );
    expect(calendarDateKey(new Date("2026-10-15T15:00:00.000Z"))).toBe(
      "2026-10-15",
    );
    expect(calendarDateKey(new Date("2026-10-15T23:59:59.000Z"))).toBe(
      "2026-10-15",
    );
    expect(calendarDateKey(new Date("2026-10-15T01:30:00.000Z"))).toBe(
      "2026-10-14",
    );
  });

  it("uses the DST offset (UTC-2) of a pre-2019 summer date", () => {
    expect(calendarDateKey(new Date("2018-01-10T02:30:00.000Z"))).toBe(
      "2018-01-10",
    );
    expect(calendarDateKey(new Date("2018-01-10T01:59:00.000Z"))).toBe(
      "2018-01-09",
    );
  });

  it("builds the in-memory form (UTC midnight) from a day key or ISO string", () => {
    expect(calendarDateFromKey("2026-10-15")?.toISOString()).toBe(
      "2026-10-15T00:00:00.000Z",
    );
    expect(calendarDateFromKey("2026-10-15T15:00:00.000Z")?.toISOString()).toBe(
      "2026-10-15T00:00:00.000Z",
    );
    expect(calendarDateFromKey("2026-02-30")).toBeNull();
    expect(calendarDateFromKey("not a date")).toBeNull();
  });

  it("labToday is the Sao Paulo day, not the UTC day, at 21:00-24:00 local", () => {
    expect(labCalendarDayKey(new Date("2026-10-16T01:00:00.000Z"))).toBe(
      "2026-10-15",
    );
    expect(labToday(new Date("2026-10-16T01:00:00.000Z")).toISOString()).toBe(
      "2026-10-15T00:00:00.000Z",
    );
    expect(labToday(new Date("2026-10-16T03:00:00.000Z")).toISOString()).toBe(
      "2026-10-16T00:00:00.000Z",
    );
  });

  it("adds days and counts days between calendar dates across month ends", () => {
    const day = new Date("2026-02-27T15:00:00.000Z");
    expect(addCalendarDays(day, 3).toISOString()).toBe(
      "2026-03-02T00:00:00.000Z",
    );
    expect(addCalendarDays(day, -27).toISOString()).toBe(
      "2026-01-31T00:00:00.000Z",
    );
    expect(
      calendarDaysBetween(
        new Date("2026-10-15T00:00:00.000Z"),
        new Date("2026-10-22T15:00:00.000Z"),
      ),
    ).toBe(7);
    expect(
      calendarDaysBetween(
        new Date("2026-10-15T00:00:00.000Z"),
        new Date("2026-10-14T15:00:00.000Z"),
      ),
    ).toBe(-1);
  });
});
