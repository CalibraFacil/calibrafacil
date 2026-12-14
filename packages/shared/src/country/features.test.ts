import { describe, expect, it } from "vitest";
import {
  hiddenModulesForCountry,
  isModuleAvailableInCountry,
  isModuleEnabledForLab,
  MODULE_COUNTRIES,
} from "./features";
import { COUNTRY_MODULES } from "./types";

describe("MODULE_COUNTRIES", () => {
  it("keeps every Brazilian module in Brazil only", () => {
    for (const module of COUNTRY_MODULES) {
      expect(MODULE_COUNTRIES[module]).toEqual(["BR"]);
    }
  });
});

describe("isModuleAvailableInCountry", () => {
  it("is true in Brazil and false elsewhere", () => {
    expect(isModuleAvailableInCountry("nfse", "BR")).toBe(true);
    expect(isModuleAvailableInCountry("icpBrasil", "br")).toBe(true);
    expect(isModuleAvailableInCountry("nfse", "CA")).toBe(false);
    expect(isModuleAvailableInCountry("inmetro", "PT")).toBe(false);
  });

  it("treats a lab without a country as Brazilian", () => {
    expect(isModuleAvailableInCountry("nfse", null)).toBe(true);
    expect(isModuleAvailableInCountry("brazilianErp", undefined)).toBe(true);
    expect(isModuleAvailableInCountry("brazilianErp", " ")).toBe(true);
  });
});

describe("isModuleEnabledForLab", () => {
  it("enables a module available in the lab's country", () => {
    expect(isModuleEnabledForLab({ country: "BR" }, "nfse")).toBe(true);
    expect(isModuleEnabledForLab({ country: null }, "inmetro")).toBe(true);
  });

  it("hides a module elsewhere unless the lab turned it on", () => {
    expect(isModuleEnabledForLab({ country: "PT" }, "nfse")).toBe(false);
    expect(
      isModuleEnabledForLab({ country: "PT", enabledModules: null }, "nfse"),
    ).toBe(false);
    expect(
      isModuleEnabledForLab(
        { country: "PT", enabledModules: ["nfse"] },
        "nfse",
      ),
    ).toBe(true);
    expect(
      isModuleEnabledForLab(
        { country: "PT", enabledModules: ["nfse"] },
        "icpBrasil",
      ),
    ).toBe(false);
  });
});

describe("hiddenModulesForCountry", () => {
  it("hides nothing in Brazil or for a lab without a country", () => {
    expect(hiddenModulesForCountry("BR")).toEqual([]);
    expect(hiddenModulesForCountry(null)).toEqual([]);
  });

  it("hides every Brazilian module elsewhere", () => {
    expect(hiddenModulesForCountry("CA")).toEqual([...COUNTRY_MODULES]);
  });
});
