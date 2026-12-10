import { describe, expect, it } from "vitest";
import { REFERENCE_STANDARD_MACHINE } from "./inventory";
import {
  CAPA_OVERDUE_STATUSES,
  CORRECTIVE_ACTION_MACHINE,
  isCapaOverdue,
} from "./quality";

describe("CORRECTIVE_ACTION_MACHINE (Q61)", () => {
  it("an effective check readies the CAPA to close; an ineffective one returns it to implementation", () => {
    expect(
      CORRECTIVE_ACTION_MACHINE.targetsOf("IMPLEMENTATION", "verify"),
    ).toEqual(["VERIFICATION", "IMPLEMENTATION"]);
    expect(CORRECTIVE_ACTION_MACHINE.allowedFrom("close")).toEqual([
      "VERIFICATION",
    ]);
  });
});

describe("isCapaOverdue", () => {
  const now = new Date("2026-06-10T12:00:00Z");
  const past = new Date("2026-06-09T12:00:00Z");

  it("binds the due date only before the effectiveness is confirmed", () => {
    expect([...CAPA_OVERDUE_STATUSES]).toEqual([
      "OPEN",
      "INVESTIGATION",
      "IMPLEMENTATION",
    ]);
    for (const status of CAPA_OVERDUE_STATUSES) {
      expect(isCapaOverdue({ status, dueDate: past }, now)).toBe(true);
    }
    // VERIFICATION is where an effective check leads: only the close is left.
    expect(isCapaOverdue({ status: "VERIFICATION", dueDate: past }, now)).toBe(
      false,
    );
    expect(isCapaOverdue({ status: "CLOSED", dueDate: past }, now)).toBe(false);
  });

  it("never flags a CAPA without a due date", () => {
    expect(isCapaOverdue({ status: "OPEN", dueDate: null }, now)).toBe(false);
  });

  // REQ-CAPA-010: the due day is a calendar day in the laboratory's zone (as a
  // job's is, REQ-CAL-003). The picker stores it at local midnight, so an
  // instant comparison would flag the CAPA from 00:00 of its own due day.
  describe("calendar-day rule (America/Sao_Paulo)", () => {
    // 10 Jun 2026, 09:00 in Sao Paulo.
    const morning = new Date("2026-06-10T12:00:00Z");
    const dueTodayLocalMidnight = new Date("2026-06-10T03:00:00Z");
    const dueYesterdayLocalMidnight = new Date("2026-06-09T03:00:00Z");

    it("a CAPA due today is not overdue, even after its due instant", () => {
      expect(
        isCapaOverdue(
          { status: "OPEN", dueDate: dueTodayLocalMidnight },
          morning,
        ),
      ).toBe(false);
      // A date typed in a UTC browser is UTC midnight of the day it names.
      expect(
        isCapaOverdue(
          { status: "OPEN", dueDate: new Date("2026-06-10T00:00:00Z") },
          morning,
        ),
      ).toBe(false);
    });

    it("a CAPA due yesterday is overdue", () => {
      expect(
        isCapaOverdue(
          { status: "INVESTIGATION", dueDate: dueYesterdayLocalMidnight },
          morning,
        ),
      ).toBe(true);
      expect(
        isCapaOverdue(
          {
            status: "IMPLEMENTATION",
            dueDate: new Date("2026-06-09T00:00:00Z"),
          },
          morning,
        ),
      ).toBe(true);
    });

    it("a CAPA due tomorrow is not overdue", () => {
      expect(
        isCapaOverdue(
          { status: "OPEN", dueDate: new Date("2026-06-11T03:00:00Z") },
          morning,
        ),
      ).toBe(false);
    });

    it("turns overdue when the laboratory's due day is over, not at 00:00 UTC", () => {
      const due = { status: "OPEN", dueDate: dueTodayLocalMidnight };
      // 23:59:59 in Sao Paulo on the due day (but already the 11th in UTC).
      expect(isCapaOverdue(due, new Date("2026-06-11T02:59:59Z"))).toBe(false);
      // 00:00 on the 11th in Sao Paulo.
      expect(isCapaOverdue(due, new Date("2026-06-11T03:00:00Z"))).toBe(true);
    });

    it("keeps the status rule: a due-yesterday CAPA in VERIFICATION or CLOSED is not overdue", () => {
      for (const status of ["VERIFICATION", "CLOSED"]) {
        expect(
          isCapaOverdue(
            { status, dueDate: dueYesterdayLocalMidnight },
            morning,
          ),
        ).toBe(false);
      }
    });
  });
});

describe("REFERENCE_STANDARD_MACHINE (Q60)", () => {
  it("an out-of-tolerance or sent standard returns to use only by renewal", () => {
    for (const from of ["OUT_OF_TOLERANCE", "SENT_FOR_CALIBRATION"]) {
      expect(
        REFERENCE_STANDARD_MACHINE.canTransition(from, "set_status", "ACTIVE"),
      ).toBe(false);
      expect(REFERENCE_STANDARD_MACHINE.canTransition(from, "renew")).toBe(
        true,
      );
    }
    expect(
      REFERENCE_STANDARD_MACHINE.canTransition(
        "INACTIVE",
        "set_status",
        "ACTIVE",
      ),
    ).toBe(true);
  });
});
