import { describe, expect, it } from "vitest";

import { labCalendarDayKey } from "./calendar-date";
import { authorizationValidity, legalRepairReminders } from "./legal-reminders";

const INSTANDSETZER = {
  kind: "DE_INSTANDSETZER",
  capabilities: ["repair", "seal"],
  validUntil: null,
};
const RSA = {
  kind: "US_RSA",
  capabilities: ["repair", "seal"],
  validUntil: "2027-06-30",
};

describe("legalRepairReminders", () => {
  const base = {
    assetIsLegal: true,
    repairFinishedAt: "2026-12-14T16:00:00.000Z",
    now: new Date("2026-12-14T18:00:00.000Z"),
    today: "2026-12-14",
  };

  it("Germany: after a repair, ask for re-verification now", () => {
    expect(
      legalRepairReminders({ ...base, authorizations: [INSTANDSETZER] }),
    ).toEqual([
      {
        kind: "reverify_after_repair",
        authorizationKind: "DE_INSTANDSETZER",
        since: "2026-12-14T16:00:00.000Z",
        dueAt: null,
        overdue: false,
      },
    ]);
  });

  it("US: the placed-in-service report is due 24 hours after the repair", () => {
    const [reminder] = legalRepairReminders({ ...base, authorizations: [RSA] });
    expect(reminder).toMatchObject({
      kind: "placed_in_service_report",
      dueAt: "2026-12-15T16:00:00.000Z",
      overdue: false,
    });
  });

  it("US: the report is overdue one millisecond after the 24 hours, not before", () => {
    const at = (iso: string) =>
      legalRepairReminders({
        ...base,
        now: new Date(iso),
        authorizations: [RSA],
      })[0]?.overdue;
    expect(at("2026-12-15T16:00:00.000Z")).toBe(false);
    expect(at("2026-12-15T16:00:00.001Z")).toBe(true);
  });

  it("24 hours cross a daylight-saving change as real hours", () => {
    const [reminder] = legalRepairReminders({
      ...base,
      repairFinishedAt: "2026-03-07T20:00:00.000Z",
      now: new Date("2026-03-08T12:00:00.000Z"),
      authorizations: [RSA],
    });
    expect(reminder?.dueAt).toBe("2026-03-08T20:00:00.000Z");
    expect(
      labCalendarDayKey(new Date(reminder?.dueAt ?? ""), "America/New_York"),
    ).toBe("2026-03-08");
  });

  it("nothing without a finished repair, a legal asset or a repairing authorization", () => {
    expect(
      legalRepairReminders({
        ...base,
        repairFinishedAt: null,
        authorizations: [RSA],
      }),
    ).toEqual([]);
    expect(
      legalRepairReminders({
        ...base,
        assetIsLegal: false,
        authorizations: [RSA],
      }),
    ).toEqual([]);
    expect(
      legalRepairReminders({
        ...base,
        authorizations: [{ ...INSTANDSETZER, capabilities: ["seal"] }],
      }),
    ).toEqual([]);
    expect(
      legalRepairReminders({
        ...base,
        authorizations: [
          {
            kind: "FR_ORGANISME_AGREE",
            capabilities: ["verify", "repair"],
            validUntil: null,
          },
        ],
      }),
    ).toEqual([]);
  });

  it("an expired authorization raises no reminder; the last valid day still does", () => {
    expect(
      legalRepairReminders({
        ...base,
        authorizations: [{ ...RSA, validUntil: "2026-12-13" }],
      }),
    ).toEqual([]);
    expect(
      legalRepairReminders({
        ...base,
        authorizations: [{ ...RSA, validUntil: "2026-12-14" }],
      }),
    ).toHaveLength(1);
  });

  it("two authorizations of one kind raise one reminder", () => {
    expect(
      legalRepairReminders({
        ...base,
        authorizations: [RSA, { ...RSA, validUntil: null }],
      }),
    ).toHaveLength(1);
  });
});

describe("authorizationValidity", () => {
  it("Brazil's permissionária: renew 30 days before it ends", () => {
    const at = (today: string) =>
      authorizationValidity({
        kind: "BR_PERMISSIONARIA",
        validUntil: "2027-03-01",
        today,
      });
    expect(at("2027-01-29")).toEqual({
      status: "valid",
      renewBy: "2027-01-30",
    });
    expect(at("2027-01-30")).toEqual({
      status: "renew_now",
      renewBy: "2027-01-30",
    });
    expect(at("2027-03-01").status).toBe("renew_now");
    expect(at("2027-03-02")).toEqual({ status: "expired", renewBy: null });
  });

  it("across a leap day", () => {
    expect(
      authorizationValidity({
        kind: "US_RSA",
        validUntil: "2028-03-15",
        today: "2028-02-14",
      }),
    ).toEqual({ status: "renew_now", renewBy: "2028-02-14" });
  });

  it("kinds without a renewal lead are valid until they end", () => {
    expect(
      authorizationValidity({
        kind: "DE_INSTANDSETZER",
        validUntil: "2027-01-01",
        today: "2026-12-31",
      }),
    ).toEqual({ status: "valid", renewBy: null });
    expect(
      authorizationValidity({
        kind: "DE_INSTANDSETZER",
        validUntil: null,
        today: "2026-12-31",
      }),
    ).toEqual({ status: "no_end", renewBy: null });
  });
});
