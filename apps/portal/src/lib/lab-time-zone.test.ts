import { afterEach, describe, expect, it } from "vitest";

import { setLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { formatInstant } from "@calibra-facil/shared/format";

import { applyPortalLabTimeZone } from "./lab-time-zone";

afterEach(() => {
  setLabTimeZone(null);
});

const ACCESSES = [
  { id: 1, labTimeZone: "America/Sao_Paulo" },
  { id: 2, labTimeZone: "America/Toronto" },
  { id: 3 },
];

describe("the portal's time zone", () => {
  it("REQ-TZ-PORTAL-1: shows dates in the zone of the laboratory behind the active customer access", () => {
    const instant = "2026-10-03T01:30:00.000Z";

    expect(applyPortalLabTimeZone(ACCESSES, 2)).toBe("America/Toronto");
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 21:30");

    expect(applyPortalLabTimeZone(ACCESSES, 1)).toBe("America/Sao_Paulo");
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 22:30");
  });

  it("REQ-TZ-PORTAL-2: an unknown access, or one without a zone, reads the default", () => {
    expect(applyPortalLabTimeZone(ACCESSES, 3)).toBe("America/Sao_Paulo");
    expect(applyPortalLabTimeZone(ACCESSES, null)).toBe("America/Sao_Paulo");
  });
});
