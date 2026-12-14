import { describe, expect, it } from "vitest";
import { portalDigestFrequenciesFor } from "./portal-digest";

describe("portalDigestFrequenciesFor", () => {
  it("REQ-DIG-001: returns ['DAILY', 'WEEKLY'] on a Monday in UTC", () => {
    const monday = new Date("2026-06-22T12:00:00Z");
    expect(monday.getUTCDay()).toBe(1); // guard: confirm day
    expect(portalDigestFrequenciesFor(monday, "UTC")).toStrictEqual([
      "DAILY",
      "WEEKLY",
    ]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Sunday (UTC day 0)", () => {
    const sunday = new Date("2026-06-21T12:00:00Z");
    expect(sunday.getUTCDay()).toBe(0);
    expect(portalDigestFrequenciesFor(sunday, "UTC")).toStrictEqual(["DAILY"]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Tuesday (UTC day 2)", () => {
    const tuesday = new Date("2026-06-23T12:00:00Z");
    expect(tuesday.getUTCDay()).toBe(2);
    expect(portalDigestFrequenciesFor(tuesday, "UTC")).toStrictEqual(["DAILY"]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Wednesday (UTC day 3)", () => {
    const wednesday = new Date("2026-06-24T12:00:00Z");
    expect(wednesday.getUTCDay()).toBe(3);
    expect(portalDigestFrequenciesFor(wednesday, "UTC")).toStrictEqual([
      "DAILY",
    ]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Thursday (UTC day 4)", () => {
    const thursday = new Date("2026-06-25T12:00:00Z");
    expect(thursday.getUTCDay()).toBe(4);
    expect(portalDigestFrequenciesFor(thursday, "UTC")).toStrictEqual([
      "DAILY",
    ]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Friday (UTC day 5)", () => {
    const friday = new Date("2026-06-26T12:00:00Z");
    expect(friday.getUTCDay()).toBe(5);
    expect(portalDigestFrequenciesFor(friday, "UTC")).toStrictEqual(["DAILY"]);
  });

  it("REQ-DIG-002: returns ['DAILY'] on Saturday (UTC day 6)", () => {
    const saturday = new Date("2026-06-27T12:00:00Z");
    expect(saturday.getUTCDay()).toBe(6);
    expect(portalDigestFrequenciesFor(saturday, "UTC")).toStrictEqual([
      "DAILY",
    ]);
  });

  it.each([
    ["America/Montreal", "2026-06-22T00:30:00Z", ["DAILY"]],
    ["America/Montreal", "2026-06-22T04:30:00Z", ["DAILY", "WEEKLY"]],
    ["America/Sao_Paulo", "2026-06-22T02:59:00Z", ["DAILY"]],
    ["America/Sao_Paulo", "2026-06-22T03:00:00Z", ["DAILY", "WEEKLY"]],
    ["Asia/Kolkata", "2026-06-21T18:30:00Z", ["DAILY", "WEEKLY"]],
    ["Pacific/Auckland", "2026-06-21T12:00:00Z", ["DAILY", "WEEKLY"]],
    ["Pacific/Auckland", "2026-06-22T12:00:00Z", ["DAILY"]],
  ])(
    "REQ-DIG-003: in %s at %s the weekly digest follows the laboratory's Monday",
    (timeZone, instant, expected) => {
      expect(
        portalDigestFrequenciesFor(new Date(instant), timeZone),
      ).toStrictEqual(expected);
    },
  );
});
