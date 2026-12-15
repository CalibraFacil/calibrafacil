import { describe, expect, it } from "vitest";

import { labCalendarDayKey } from "./calendar-date";
import {
  legalIntervalPresetById,
  MX_ANNUAL_WINDOWS,
  MX_SEMIANNUAL_WINDOWS,
} from "./country/legal-metrology";
import {
  addMonthsClamped,
  computeLegalDueDate,
  isValidWindowSet,
  legalDueStatus,
  legalRequestByDate,
  nextVerificationWindow,
  parseDayKey,
  windowContaining,
  type LegalIntervalRule,
} from "./legal-due-date";

function dueOf(rule: LegalIntervalRule, last: string | null, extra = {}) {
  return computeLegalDueDate(rule, { lastVerification: last, ...extra });
}

function presetRule(id: string): LegalIntervalRule {
  const preset = legalIntervalPresetById(id);
  if (!preset) throw new Error(`missing preset ${id}`);
  return preset.rule;
}

describe("parseDayKey", () => {
  it("accepts real days and rejects impossible ones", () => {
    expect(parseDayKey("2024-02-29")).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(parseDayKey("2025-02-29")).toBeNull();
    expect(parseDayKey("1900-02-29")).toBeNull();
    expect(parseDayKey("2000-02-29")).not.toBeNull();
    expect(parseDayKey("2025-13-01")).toBeNull();
    expect(parseDayKey("2025-04-31")).toBeNull();
    expect(parseDayKey("")).toBeNull();
    expect(parseDayKey(null)).toBeNull();
  });

  it("reads the day part of a timestamp string", () => {
    expect(parseDayKey("2025-06-30T23:00:00.000Z")).toEqual({
      year: 2025,
      month: 6,
      day: 30,
    });
  });
});

describe("addMonthsClamped", () => {
  it("clamps the 31st and leap days to the end of the target month", () => {
    expect(addMonthsClamped({ year: 2025, month: 1, day: 31 }, 1)).toEqual({
      year: 2025,
      month: 2,
      day: 28,
    });
    expect(addMonthsClamped({ year: 2024, month: 1, day: 31 }, 1)).toEqual({
      year: 2024,
      month: 2,
      day: 29,
    });
    expect(addMonthsClamped({ year: 2024, month: 2, day: 29 }, 12)).toEqual({
      year: 2025,
      month: 2,
      day: 28,
    });
    expect(addMonthsClamped({ year: 2024, month: 2, day: 29 }, 48)).toEqual({
      year: 2028,
      month: 2,
      day: 29,
    });
  });

  it("goes backwards across a year", () => {
    expect(addMonthsClamped({ year: 2026, month: 1, day: 15 }, -1)).toEqual({
      year: 2025,
      month: 12,
      day: 15,
    });
  });
});

describe("existing kinds keep their dates", () => {
  it("fixed months from the last verification", () => {
    expect(
      dueOf(
        { kind: "fixed_months", valueMonths: 12, anchor: "last_verification" },
        "2025-03-31",
      ).dueDate,
    ).toBe("2026-03-31");
  });

  it("Brazil's calendar-year anchor ends on 31 December of the next year", () => {
    const rule: LegalIntervalRule = {
      kind: "fixed_months",
      valueMonths: 12,
      anchor: "calendar_year",
    };
    expect(dueOf(rule, "2025-01-01").dueDate).toBe("2026-12-31");
    expect(dueOf(rule, "2025-12-31").dueDate).toBe("2026-12-31");
  });

  it("ceiling from installation", () => {
    const due = computeLegalDueDate(
      { kind: "max_months_from_install", valueMonths: 84 },
      { lastVerification: null, install: "2020-02-29" },
    );
    expect(due).toMatchObject({
      dueDate: "2027-02-28",
      isCeiling: true,
      basis: "install",
    });
  });

  it("per technology from the first verification", () => {
    const due = computeLegalDueDate(
      {
        kind: "per_technology",
        valueMonths: 120,
        anchor: "first_verification",
      },
      { lastVerification: "2024-05-01", firstVerification: "2019-05-10" },
    );
    expect(due).toMatchObject({
      dueDate: "2029-05-10",
      basis: "first_verification",
    });
  });

  it("no anchor, no date", () => {
    expect(
      dueOf(
        { kind: "fixed_months", valueMonths: 24, anchor: "last_verification" },
        null,
      ).dueDate,
    ).toBeNull();
  });
});

describe("no legal due date (NL, GB, IE, US)", () => {
  it.each(["NL.nawi", "GB.nawi", "IE.nawi", "US.nawi"])(
    "%s never yields a date, even with a verification",
    (id) => {
      const due = dueOf(presetRule(id), "2025-06-01");
      expect(due.dueDate).toBeNull();
      expect(due.noLegalDueDate).toBe(true);
      expect(legalDueStatus({ due, today: "2030-01-01" })).toBe("no_due_date");
    },
  );
});

describe("years after the calendar year (BR, AT)", () => {
  it("Brazil: one year counted after the calendar year of the verification", () => {
    const rule = presetRule("BR.nawi");
    expect(dueOf(rule, "2025-01-01").dueDate).toBe("2026-12-31");
    expect(dueOf(rule, "2025-12-31").dueDate).toBe("2026-12-31");
    expect(dueOf(rule, "2024-02-29").dueDate).toBe("2025-12-31");
  });

  it("matches the legacy calendar-year rule Brazil's catalog stores", () => {
    const legacy: LegalIntervalRule = {
      kind: "fixed_months",
      valueMonths: 12,
      anchor: "calendar_year",
    };
    for (const day of [
      "2025-01-01",
      "2025-07-15",
      "2025-12-31",
      "2024-02-29",
    ]) {
      expect(dueOf(presetRule("BR.nawi"), day).dueDate).toBe(
        dueOf(legacy, day).dueDate,
      );
    }
  });

  it("Austria: two years from the calendar year after", () => {
    const rule = presetRule("AT.nawi");
    expect(dueOf(rule, "2025-01-02").dueDate).toBe("2027-12-31");
    expect(dueOf(rule, "2025-12-31").dueDate).toBe("2027-12-31");
    expect(dueOf(presetRule("AT.weights.fine"), "2025-06-30").dueDate).toBe(
      "2029-12-31",
    );
  });
});

describe("ends on 31 December (DE)", () => {
  const rule = presetRule("DE.nawi");

  it("rounds a period of a year or more to the end of its year", () => {
    expect(dueOf(rule, "2025-01-01").dueDate).toBe("2027-12-31");
    expect(dueOf(rule, "2025-12-31").dueDate).toBe("2027-12-31");
    expect(dueOf(presetRule("DE.nawi.over_3000kg"), "2025-06-30").dueDate).toBe(
      "2028-12-31",
    );
    expect(dueOf(presetRule("DE.weights"), "2024-02-29").dueDate).toBe(
      "2028-12-31",
    );
  });

  it("ends a period under a year at the end of its month", () => {
    const short: LegalIntervalRule = {
      kind: "ends_on_december_31",
      valueMonths: 6,
      continueLatePeriod: false,
    };
    expect(dueOf(short, "2025-08-31").dueDate).toBe("2026-02-28");
    expect(dueOf(short, "2023-08-31").dueDate).toBe("2024-02-29");
    expect(dueOf(short, "2025-06-01").dueDate).toBe("2025-12-31");
  });

  it("an 18-month period ends on 31 December of the year it runs out in", () => {
    const rule18: LegalIntervalRule = {
      kind: "ends_on_december_31",
      valueMonths: 18,
      continueLatePeriod: false,
    };
    expect(dueOf(rule18, "2025-06-30").dueDate).toBe("2026-12-31");
    expect(dueOf(rule18, "2025-07-01").dueDate).toBe("2027-12-31");
  });

  it("a late verification continues the old period", () => {
    const due = dueOf(rule, "2026-02-10", { previousDue: "2025-12-31" });
    expect(due).toMatchObject({ dueDate: "2027-12-31", basis: "previous_due" });
  });

  it("an on-time verification counts from itself", () => {
    const due = dueOf(rule, "2025-11-10", { previousDue: "2025-12-31" });
    expect(due).toMatchObject({
      dueDate: "2027-12-31",
      basis: "last_verification",
    });
  });

  it("a verification more than a year late counts from itself", () => {
    const due = dueOf(rule, "2027-03-01", { previousDue: "2025-12-31" });
    expect(due).toMatchObject({
      dueDate: "2029-12-31",
      basis: "last_verification",
    });
  });

  it("the boundary: exactly one year late still continues", () => {
    const due = dueOf(rule, "2026-12-31", { previousDue: "2025-12-31" });
    expect(due).toMatchObject({ dueDate: "2027-12-31", basis: "previous_due" });
  });

  it("does not continue when the rule says not to", () => {
    const due = dueOf(
      {
        kind: "ends_on_december_31",
        valueMonths: 24,
        continueLatePeriod: false,
      },
      "2026-02-10",
      { previousDue: "2025-12-31" },
    );
    expect(due.dueDate).toBe("2028-12-31");
  });
});

describe("verification windows (MX)", () => {
  it("validates window sets", () => {
    expect(isValidWindowSet(MX_ANNUAL_WINDOWS)).toBe(true);
    expect(isValidWindowSet(MX_SEMIANNUAL_WINDOWS)).toBe(true);
    expect(isValidWindowSet([])).toBe(false);
    expect(isValidWindowSet([{ from: "05-31", to: "01-01" }])).toBe(false);
    expect(isValidWindowSet([{ from: "02-30", to: "03-01" }])).toBe(false);
    expect(
      isValidWindowSet([
        { from: "01-01", to: "06-30" },
        { from: "06-30", to: "09-30" },
      ]),
    ).toBe(false);
  });

  it("annual: verified inside the window, due by 31 May of the next year", () => {
    const due = dueOf(presetRule("MX.nawi.annual"), "2025-03-10");
    expect(due).toMatchObject({
      windowOpens: "2026-01-01",
      dueDate: "2026-05-31",
    });
  });

  it("annual: a verification on 1 January moves to the next year's window", () => {
    expect(dueOf(presetRule("MX.nawi.annual"), "2025-01-01").dueDate).toBe(
      "2026-05-31",
    );
  });

  it("annual: a late verification (after May) still waits for January", () => {
    expect(dueOf(presetRule("MX.nawi.annual"), "2025-10-20")).toMatchObject({
      windowOpens: "2026-01-01",
      dueDate: "2026-05-31",
    });
  });

  it("semiannual: first-window verification is due in July–September", () => {
    expect(dueOf(presetRule("MX.nawi.semiannual"), "2025-02-14")).toMatchObject(
      {
        windowOpens: "2025-07-01",
        dueDate: "2025-09-30",
      },
    );
  });

  it("semiannual: second-window verification is due January–March", () => {
    expect(dueOf(presetRule("MX.nawi.semiannual"), "2025-07-01")).toMatchObject(
      {
        windowOpens: "2026-01-01",
        dueDate: "2026-03-31",
      },
    );
    expect(dueOf(presetRule("MX.nawi.semiannual"), "2025-09-30").dueDate).toBe(
      "2026-03-31",
    );
  });

  it("semiannual: between windows, the next window", () => {
    expect(dueOf(presetRule("MX.nawi.semiannual"), "2025-04-15").dueDate).toBe(
      "2025-09-30",
    );
    expect(dueOf(presetRule("MX.nawi.semiannual"), "2025-12-31").dueDate).toBe(
      "2026-03-31",
    );
  });

  it("finds the window a day sits in", () => {
    expect(windowContaining(MX_SEMIANNUAL_WINDOWS, "2025-03-31")).toEqual({
      opens: "2025-01-01",
      closes: "2025-03-31",
    });
    expect(windowContaining(MX_SEMIANNUAL_WINDOWS, "2025-04-01")).toBeNull();
    expect(nextVerificationWindow(MX_ANNUAL_WINDOWS, "2024-02-29")).toEqual({
      opens: "2025-01-01",
      closes: "2025-05-31",
    });
  });

  it("a window ending on 29 February clamps in common years", () => {
    const windows = [{ from: "02-01", to: "02-29" }];
    expect(nextVerificationWindow(windows, "2025-03-01")).toEqual({
      opens: "2026-02-01",
      closes: "2026-02-28",
    });
    expect(nextVerificationWindow(windows, "2027-03-01")).toEqual({
      opens: "2028-02-01",
      closes: "2028-02-29",
    });
  });
});

describe("plain months (FR, BE, ES, PT, IT, PL, CA)", () => {
  it.each([
    ["FR.nawi", "2025-01-31", "2026-01-31"],
    ["FR.nawi.direct_sale_30kg", "2024-02-29", "2026-02-28"],
    ["BE.nawi", "2024-02-29", "2028-02-29"],
    ["ES.nawi", "2025-05-31", "2027-05-31"],
    ["PT.nawi", "2025-12-31", "2026-12-31"],
    ["IT.nawi", "2025-08-31", "2028-08-31"],
    ["IT.weights", "2025-08-31", "2029-08-31"],
    ["PL.nawi", "2025-01-31", "2027-02-28"],
    ["CA.nawi.retail_food", "2025-03-15", "2030-03-15"],
    ["CA.nawi.fishing", "2025-03-15", "2026-03-15"],
  ])("%s verified %s is due %s", (id, last, expected) => {
    expect(dueOf(presetRule(id), last).dueDate).toBe(expected);
  });
});

describe("request lead and status", () => {
  it("Spain: request at least one month before", () => {
    expect(legalRequestByDate("2027-05-31", { months: 1 })).toBe("2027-04-30");
    expect(legalRequestByDate("2027-03-31", { months: 1 })).toBe("2027-02-28");
    expect(legalRequestByDate("2028-03-31", { months: 1 })).toBe("2028-02-29");
  });

  it("Portugal 30 days, Italy 5 days, across month and year ends", () => {
    expect(legalRequestByDate("2026-01-15", { days: 30 })).toBe("2025-12-16");
    expect(legalRequestByDate("2028-03-03", { days: 5 })).toBe("2028-02-27");
    expect(legalRequestByDate("2027-03-03", { days: 5 })).toBe("2027-02-26");
  });

  it("no lead, no request date", () => {
    expect(legalRequestByDate("2027-05-31", null)).toBeNull();
    expect(legalRequestByDate("2027-05-31", { days: 0 })).toBeNull();
    expect(legalRequestByDate(null, { days: 5 })).toBeNull();
  });

  it("status moves from not due to request now to overdue", () => {
    const due = { dueDate: "2027-05-31", windowOpens: null };
    const lead = { months: 1 };
    expect(
      legalDueStatus({ due, today: "2027-04-29", requestLead: lead }),
    ).toBe("not_due");
    expect(
      legalDueStatus({ due, today: "2027-04-30", requestLead: lead }),
    ).toBe("request_now");
    expect(
      legalDueStatus({ due, today: "2027-05-31", requestLead: lead }),
    ).toBe("request_now");
    expect(
      legalDueStatus({ due, today: "2027-06-01", requestLead: lead }),
    ).toBe("overdue");
  });

  it("a window is open from its first day to its last", () => {
    const due = { dueDate: "2026-05-31", windowOpens: "2026-01-01" };
    expect(legalDueStatus({ due, today: "2025-12-31" })).toBe("not_due");
    expect(legalDueStatus({ due, today: "2026-01-01" })).toBe("window_open");
    expect(legalDueStatus({ due, today: "2026-05-31" })).toBe("window_open");
    expect(legalDueStatus({ due, today: "2026-06-01" })).toBe("overdue");
  });
});

describe("the lab's time zone decides the calendar day", () => {
  it("a verification late on 31 December in Mexico City is still in that year", () => {
    const instant = new Date("2026-01-01T05:30:00.000Z");
    const day = labCalendarDayKey(instant, "America/Mexico_City");
    expect(day).toBe("2025-12-31");
    expect(dueOf(presetRule("MX.nawi.semiannual"), day).dueDate).toBe(
      "2026-03-31",
    );
    expect(dueOf(presetRule("MX.nawi.annual"), day).dueDate).toBe("2026-05-31");
  });

  it("the same instant is already 1 January in Berlin and Vienna", () => {
    const instant = new Date("2025-12-31T23:30:00.000Z");
    expect(labCalendarDayKey(instant, "America/Sao_Paulo")).toBe("2025-12-31");
    const berlin = labCalendarDayKey(instant, "Europe/Berlin");
    expect(berlin).toBe("2026-01-01");
    expect(dueOf(presetRule("DE.nawi"), berlin).dueDate).toBe("2028-12-31");
    expect(
      dueOf(presetRule("AT.nawi"), labCalendarDayKey(instant, "Europe/Vienna"))
        .dueDate,
    ).toBe("2028-12-31");
    expect(
      dueOf(
        presetRule("BR.nawi"),
        labCalendarDayKey(instant, "America/Sao_Paulo"),
      ).dueDate,
    ).toBe("2026-12-31");
  });

  it("today in the lab's zone decides when a window opens", () => {
    const due = { dueDate: "2026-05-31", windowOpens: "2026-01-01" };
    const instant = new Date("2026-01-01T03:00:00.000Z");
    expect(
      legalDueStatus({
        due,
        today: labCalendarDayKey(instant, "America/Mexico_City"),
      }),
    ).toBe("not_due");
    expect(
      legalDueStatus({
        due,
        today: labCalendarDayKey(instant, "Europe/Madrid"),
      }),
    ).toBe("window_open");
  });

  it("Canada's Pacific lab and Newfoundland lab see different days", () => {
    const instant = new Date("2026-03-15T06:00:00.000Z");
    const vancouver = labCalendarDayKey(instant, "America/Vancouver");
    const stJohns = labCalendarDayKey(instant, "America/St_Johns");
    expect(vancouver).toBe("2026-03-14");
    expect(stJohns).toBe("2026-03-15");
    expect(dueOf(presetRule("CA.nawi.fishing"), vancouver).dueDate).toBe(
      "2027-03-14",
    );
    expect(dueOf(presetRule("CA.nawi.fishing"), stJohns).dueDate).toBe(
      "2027-03-15",
    );
  });
});
