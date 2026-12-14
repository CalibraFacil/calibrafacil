import { describe, expect, it } from "vitest";

import {
  decidePortalIntervalWrite,
  deriveNextCalibrationDate,
} from "./portal-asset-interval";

describe("decidePortalIntervalWrite", () => {
  it("allows when the asset is in scope (any regime)", () => {
    expect(
      decidePortalIntervalWrite({
        asset: { customerId: 7 },
        scopedCustomerIds: [7, 9],
      }),
    ).toEqual({ allowed: true });
  });

  it("rejects a missing asset with 404", () => {
    expect(
      decidePortalIntervalWrite({ asset: null, scopedCustomerIds: [7] }),
    ).toEqual({ allowed: false, status: 404, reason: "asset_not_found" });
  });

  it("rejects an out-of-scope asset with 404", () => {
    expect(
      decidePortalIntervalWrite({
        asset: { customerId: 99 },
        scopedCustomerIds: [7, 9],
      }),
    ).toEqual({ allowed: false, status: 404, reason: "asset_not_found" });
  });
});

describe("deriveNextCalibrationDate", () => {
  it("adds the interval in months", () => {
    const next = deriveNextCalibrationDate(new Date(Date.UTC(2026, 0, 15)), 12);
    expect(next?.toISOString()).toBe("2027-01-15T00:00:00.000Z");
  });

  it("rolls the year over for intervals past December", () => {
    const next = deriveNextCalibrationDate(new Date(Date.UTC(2026, 10, 10)), 6);
    expect(next?.toISOString()).toBe("2027-05-10T00:00:00.000Z");
  });

  it("clamps the day to the last day of the target month", () => {
    const next = deriveNextCalibrationDate(new Date(Date.UTC(2026, 0, 31)), 1);
    expect(next?.toISOString()).toBe("2026-02-28T00:00:00.000Z");
  });

  it("returns null when there is no last-calibration date", () => {
    expect(deriveNextCalibrationDate(null, 12)).toBeNull();
  });
});
