import { describe, expect, it } from "vitest";

import {
  capacityWithUnit,
  instrumentAuthorityNumber,
  stockForecast,
} from "./mark-reporting";

describe("stock forecast", () => {
  it("says nothing was used when there is no use", () => {
    expect(
      stockForecast({ inStock: 20, usedInWindow: 0, daysSinceFirstUse: null }),
    ).toEqual({ kind: "no_use" });
  });

  it("does not extrapolate from a single use", () => {
    expect(
      stockForecast({ inStock: 19, usedInWindow: 1, daysSinceFirstUse: 0 }),
    ).toEqual({ kind: "too_little_history", used: 1, minimum: 5 });
  });

  it("waits for four weeks of history even with many uses", () => {
    expect(
      stockForecast({ inStock: 19, usedInWindow: 12, daysSinceFirstUse: 6 }),
    ).toMatchObject({ kind: "too_little_history" });
  });

  it("divides by the weeks actually observed, not by the whole window", () => {
    expect(
      stockForecast({ inStock: 40, usedInWindow: 10, daysSinceFirstUse: 35 }),
    ).toEqual({ kind: "weeks", weeks: 20 });
    expect(
      stockForecast({ inStock: 26, usedInWindow: 13, daysSinceFirstUse: 400 }),
    ).toEqual({ kind: "weeks", weeks: 26 });
  });
});

describe("capacity with its unit", () => {
  it("reads grams of a scale in kilograms", () => {
    expect(capacityWithUnit(15000, "g")).toBe("15 kg");
    expect(capacityWithUnit("1500", "g")).toBe("1,5 kg");
  });

  it("keeps small capacities in their own unit", () => {
    expect(capacityWithUnit(620, "g")).toBe("620 g");
    expect(capacityWithUnit(300, "kg")).toBe("300 kg");
  });

  it("keeps a value it cannot read, and nothing when empty", () => {
    expect(capacityWithUnit("15/30 kg", "g")).toBe("15/30 kg");
    expect(capacityWithUnit(15000, null)).toBe("15000");
    expect(capacityWithUnit(null, "g")).toBeNull();
    expect(capacityWithUnit("  ", "g")).toBeNull();
  });
});

describe("instrument number at the authority", () => {
  it("reads the registration the instrument types store", () => {
    expect(
      instrumentAuthorityNumber({
        capacity: 15000,
        portaria: "Portaria Inmetro nº 236/1994",
        inmetroRegistration: " 12094417 ",
      }),
    ).toBe("12094417");
    expect(instrumentAuthorityNumber({ inmetroRegistration: 5501 })).toBe(
      "5501",
    );
  });

  it("is empty when the instrument has no registration", () => {
    expect(instrumentAuthorityNumber(null)).toBeNull();
    expect(instrumentAuthorityNumber({ inmetroRegistration: "  " })).toBeNull();
    expect(
      instrumentAuthorityNumber({ portaria: "Portaria Inmetro nº 236/1994" }),
    ).toBeNull();
  });
});
