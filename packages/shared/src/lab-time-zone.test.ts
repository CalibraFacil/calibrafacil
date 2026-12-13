import { afterEach, describe, expect, it } from "vitest";

import { isLabDayWithinBounds } from "./accreditation";
import {
  DEFAULT_LAB_TIME_ZONE,
  calendarDateKey,
  endOfLabDayOf,
  getDateOnlyDay,
  isCalendarDatePast,
  isSupportedTimeZone,
  labCalendarDayKey,
  labDaysUntil,
  labTimeZone,
  labToday,
  labTodaySql,
  resolveLabTimeZone,
  setLabTimeZone,
  startOfLabDay,
  startOfLabMonth,
  supportedTimeZones,
  toCalendarDate,
} from "./calendar-date";
import {
  formatCalendarDate,
  formatInstant,
  formatTimeZoneOffset,
} from "./format";

const SAO_PAULO = "America/Sao_Paulo";
// Montreal's IANA name is an alias of America/Toronto (same rules).
const MONTREAL = "America/Toronto";
const UTC = "UTC";
// +05:30 all year, no DST: a zone whose offset is not a whole hour.
const KOLKATA = "Asia/Kolkata";

afterEach(() => {
  setLabTimeZone(null);
});

describe("the laboratory's time zone", () => {
  it("is America/Sao_Paulo until a laboratory chooses another", () => {
    expect(DEFAULT_LAB_TIME_ZONE).toBe(SAO_PAULO);
    expect(labTimeZone()).toBe(SAO_PAULO);
    expect(resolveLabTimeZone(null)).toBe(SAO_PAULO);
    expect(resolveLabTimeZone("Mars/Olympus_Mons")).toBe(SAO_PAULO);
    expect(resolveLabTimeZone(MONTREAL)).toBe(MONTREAL);
  });

  it("accepts the runtime's IANA zones and their aliases, nothing else", () => {
    for (const zone of [
      SAO_PAULO,
      MONTREAL,
      "America/Montreal",
      UTC,
      KOLKATA,
      "Asia/Calcutta",
      "Asia/Kathmandu",
    ]) {
      expect(isSupportedTimeZone(zone), zone).toBe(true);
    }
    for (const zone of [
      "",
      "Mars/Olympus_Mons",
      "+05:30",
      "America/Sao_Paulo'; drop table organization; --",
      "GMT-3 ",
      42,
      null,
    ]) {
      expect(isSupportedTimeZone(zone), String(zone)).toBe(false);
    }
    expect(supportedTimeZones()).toContain(MONTREAL);
    expect(supportedTimeZones()).toContain(UTC);
  });

  it("is set for the whole tab with setLabTimeZone (an unsupported one falls back)", () => {
    const instant = "2026-10-03T01:30:00.000Z";
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 22:30");

    setLabTimeZone(MONTREAL);
    expect(labTimeZone()).toBe(MONTREAL);
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 21:30");

    setLabTimeZone("not a zone");
    expect(labTimeZone()).toBe(SAO_PAULO);
  });

  it("an explicit timeZone wins over the active one", () => {
    setLabTimeZone(KOLKATA);
    expect(
      formatInstant("2026-10-03T01:30:00.000Z", "date-time", {
        timeZone: SAO_PAULO,
      }),
    ).toBe("02/10/2026, 22:30");
  });
});

describe("formatInstant across zones", () => {
  // 01:30 UTC on 3 October.
  const instant = "2026-10-03T01:30:00.000Z";

  it.each([
    [SAO_PAULO, "02/10/2026, 22:30"],
    [MONTREAL, "02/10/2026, 21:30"],
    [UTC, "03/10/2026, 01:30"],
    [KOLKATA, "03/10/2026, 07:00"],
  ])("%s reads %s", (timeZone, expected) => {
    expect(formatInstant(instant, "date-time", { timeZone })).toBe(expected);
  });

  it("follows Montreal's daylight saving time (UTC−05:00 in winter, UTC−04:00 in summer)", () => {
    expect(
      formatInstant("2026-01-15T03:30:00.000Z", "date-time", {
        timeZone: MONTREAL,
      }),
    ).toBe("14/01/2026, 22:30");
    expect(
      formatInstant("2026-07-15T03:30:00.000Z", "date-time", {
        timeZone: MONTREAL,
      }),
    ).toBe("14/07/2026, 23:30");
  });

  it("jumps from 01:59 to 03:00 when DST starts (8 March 2026) and repeats 01:30 when it ends (1 November 2026)", () => {
    const time = (iso: string) =>
      formatInstant(iso, "time", { timeZone: MONTREAL });
    expect(time("2026-03-08T06:59:00.000Z")).toBe("01:59");
    expect(time("2026-03-08T07:00:00.000Z")).toBe("03:00");
    expect(time("2026-11-01T05:30:00.000Z")).toBe("01:30");
    expect(time("2026-11-01T06:30:00.000Z")).toBe("01:30");
  });
});

describe("which day an instant belongs to", () => {
  it("is the laboratory's day in its zone", () => {
    // 22:30 in Montreal on 15 October is already the 16th in UTC and Kolkata.
    const lateEvening = new Date("2026-10-16T02:30:00.000Z");
    expect(labCalendarDayKey(lateEvening, SAO_PAULO)).toBe("2026-10-15");
    expect(labCalendarDayKey(lateEvening, MONTREAL)).toBe("2026-10-15");
    expect(labCalendarDayKey(lateEvening, UTC)).toBe("2026-10-16");
    expect(labCalendarDayKey(lateEvening, KOLKATA)).toBe("2026-10-16");
  });

  it("changes at Montreal's midnight on the days DST starts and ends", () => {
    // 7 March is still EST (−05:00); 1 November begins in EDT (−04:00).
    expect(
      labCalendarDayKey(new Date("2026-03-08T04:59:00.000Z"), MONTREAL),
    ).toBe("2026-03-07");
    expect(
      labCalendarDayKey(new Date("2026-03-08T05:00:00.000Z"), MONTREAL),
    ).toBe("2026-03-08");
    expect(
      labCalendarDayKey(new Date("2026-11-01T03:59:00.000Z"), MONTREAL),
    ).toBe("2026-10-31");
    expect(
      labCalendarDayKey(new Date("2026-11-01T04:00:00.000Z"), MONTREAL),
    ).toBe("2026-11-01");
  });

  it("starts and ends each day at the zone's own midnight, half-hour offsets and DST days included", () => {
    expect(startOfLabDay(2026, 3, 8, MONTREAL).toISOString()).toBe(
      "2026-03-08T05:00:00.000Z",
    );
    expect(startOfLabDay(2026, 3, 9, MONTREAL).toISOString()).toBe(
      "2026-03-09T04:00:00.000Z",
    );
    expect(startOfLabDay(2026, 11, 1, MONTREAL).toISOString()).toBe(
      "2026-11-01T04:00:00.000Z",
    );
    expect(startOfLabDay(2026, 11, 2, MONTREAL).toISOString()).toBe(
      "2026-11-02T05:00:00.000Z",
    );
    expect(startOfLabDay(2026, 10, 3, KOLKATA).toISOString()).toBe(
      "2026-10-02T18:30:00.000Z",
    );
    expect(startOfLabDay(2026, 10, 3, UTC).toISOString()).toBe(
      "2026-10-03T00:00:00.000Z",
    );
    expect(startOfLabDay(2026, 10, 3, SAO_PAULO).toISOString()).toBe(
      "2026-10-03T03:00:00.000Z",
    );
    // The 25-hour day when DST ends.
    expect(
      endOfLabDayOf(
        new Date("2026-11-01T12:00:00.000Z"),
        MONTREAL,
      ).toISOString(),
    ).toBe("2026-11-02T04:59:59.999Z");
    expect(
      startOfLabMonth(
        new Date("2026-11-15T12:00:00.000Z"),
        MONTREAL,
      ).toISOString(),
    ).toBe("2026-11-01T04:00:00.000Z");
    expect(
      startOfLabMonth(
        new Date("2026-10-15T12:00:00.000Z"),
        KOLKATA,
      ).toISOString(),
    ).toBe("2026-09-30T18:30:00.000Z");
  });

  it("finds the first minute of a day whose midnight DST skips (São Paulo, 4 November 2018)", () => {
    // Brazil's last DST began at 00:00 on 4 November 2018: the day starts at 01:00 (03:00Z).
    expect(startOfLabDay(2018, 11, 4, SAO_PAULO).toISOString()).toBe(
      "2018-11-04T03:00:00.000Z",
    );
    expect(startOfLabDay(2018, 11, 3, SAO_PAULO).toISOString()).toBe(
      "2018-11-03T03:00:00.000Z",
    );
  });
});

describe("date-only values (Postgres `date` columns)", () => {
  const ZONES = [SAO_PAULO, MONTREAL, UTC, KOLKATA];

  it.each(ZONES)(
    "an exact UTC midnight names its UTC day in %s",
    (timeZone) => {
      expect(
        formatCalendarDate("2026-10-15T00:00:00.000Z", "date", { timeZone }),
      ).toBe("15/10/2026");
      expect(
        calendarDateKey(new Date("2026-01-01T00:00:00.000Z"), timeZone),
      ).toBe("2026-01-01");
    },
  );

  it("any other instant names its day in the laboratory's zone (a date picker's local midnight)", () => {
    // Local midnight of 15 October, as each zone's picker stores it.
    expect(
      getDateOnlyDay(new Date("2026-10-15T04:00:00.000Z"), MONTREAL),
    ).toEqual({ year: 2026, month: 10, day: 15 });
    expect(
      getDateOnlyDay(new Date("2026-10-14T18:30:00.000Z"), KOLKATA),
    ).toEqual({ year: 2026, month: 10, day: 15 });
    expect(
      formatCalendarDate("2026-10-15T03:00:00.000Z", "date", {
        timeZone: SAO_PAULO,
      }),
    ).toBe("15/10/2026");
    // Local noon reads the same day in Montreal.
    expect(
      formatCalendarDate("2026-10-15T16:00:00.000Z", "date", {
        timeZone: MONTREAL,
      }),
    ).toBe("15/10/2026");
    expect(
      toCalendarDate(
        new Date("2026-10-16T02:30:00.000Z"),
        MONTREAL,
      ).toISOString(),
    ).toBe("2026-10-15T00:00:00.000Z");
  });
});

describe("today, overdue and day counts", () => {
  // 22:30 on 15 October in Montreal, 23:30 in São Paulo, already the 16th in
  // UTC and in Kolkata.
  const now = new Date("2026-10-16T02:30:00.000Z");
  const dueOn15 = new Date("2026-10-15T00:00:00.000Z");

  it.each([
    [SAO_PAULO, "2026-10-15", false, 0],
    [MONTREAL, "2026-10-15", false, 0],
    [UTC, "2026-10-16", true, -1],
    [KOLKATA, "2026-10-16", true, -1],
  ] as const)(
    "%s: today is %s, a bill due on the 15th past=%s, %i days left",
    (timeZone, today, past, daysLeft) => {
      expect(labToday(now, timeZone).toISOString().slice(0, 10)).toBe(today);
      expect(isCalendarDatePast(dueOn15, now, timeZone)).toBe(past);
      expect(labDaysUntil(dueOn15, now, timeZone)).toBe(daysLeft);
    },
  );

  it("names a laboratory's today in SQL, refusing anything that is not a zone", () => {
    expect(labTodaySql(MONTREAL)).toBe(
      "(now() AT TIME ZONE 'America/Toronto')::date",
    );
    expect(() => labTodaySql("UTC'; select 1; --")).toThrow(RangeError);
  });

  it("reads the accreditation window by the laboratory's day", () => {
    const validUntil = "2026-10-15T00:00:00.000Z";
    expect(isLabDayWithinBounds(null, validUntil, now, MONTREAL)).toBe(true);
    expect(isLabDayWithinBounds(null, validUntil, now, SAO_PAULO)).toBe(true);
    expect(isLabDayWithinBounds(null, validUntil, now, UTC)).toBe(false);
  });
});

describe("formatTimeZoneOffset", () => {
  it("writes the offset in force at the instant", () => {
    const january = new Date("2026-01-15T12:00:00.000Z");
    const july = new Date("2026-07-15T12:00:00.000Z");
    expect(formatTimeZoneOffset(MONTREAL, january)).toBe("UTC−05:00");
    expect(formatTimeZoneOffset(MONTREAL, july)).toBe("UTC−04:00");
    expect(formatTimeZoneOffset(SAO_PAULO, july)).toBe("UTC−03:00");
    expect(formatTimeZoneOffset(KOLKATA, july)).toBe("UTC+05:30");
    expect(formatTimeZoneOffset(UTC, july)).toBe("UTC");
  });
});
