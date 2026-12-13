import { afterEach, describe, expect, it } from "vitest";

import { setLabTimeZone } from "@calibra-facil/shared/calendar-date";
import { formatInstant } from "@calibra-facil/shared/format";

import { applyPortalLabTimeZone } from "./lab-time-zone";

afterEach(() => {
  setLabTimeZone(null);
});

const ORGANIZATIONS = [
  { id: "client-br", labTimeZone: "America/Sao_Paulo" },
  { id: "client-ca", labTimeZone: "America/Toronto" },
  { id: "client-old" },
];

describe("the portal's time zone", () => {
  it("REQ-TZ-PORTAL-1: shows dates in the zone of the laboratory behind the active client organization", () => {
    const instant = "2026-10-03T01:30:00.000Z";

    expect(applyPortalLabTimeZone(ORGANIZATIONS, "client-ca")).toBe(
      "America/Toronto",
    );
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 21:30");

    expect(applyPortalLabTimeZone(ORGANIZATIONS, "client-br")).toBe(
      "America/Sao_Paulo",
    );
    expect(formatInstant(instant, "date-time")).toBe("02/10/2026, 22:30");
  });

  it("REQ-TZ-PORTAL-2: an unknown organization, or one without a zone, reads the default", () => {
    expect(applyPortalLabTimeZone(ORGANIZATIONS, "client-old")).toBe(
      "America/Sao_Paulo",
    );
    expect(applyPortalLabTimeZone(ORGANIZATIONS, null)).toBe(
      "America/Sao_Paulo",
    );
  });
});
