import { describe, expect, it } from "vitest";

import { isValidWindowSet } from "../legal-due-date";
import { COUNTRY_PROFILES } from "./profiles";
import {
  authorizationKindsForCountry,
  isSafeReferenceUrl,
  LEGAL_INTERVAL_PRESETS,
  LEGAL_METROLOGY_AUTHORIZATION_REGISTRY,
  legalInstrumentCategoryForAssetType,
  legalIntervalPresetsFor,
  MODEL_APPROVAL_KINDS,
  MODEL_APPROVAL_REGISTRY,
  modelApprovalKindsForCountry,
  suggestLegalInterval,
} from "./legal-metrology";
import {
  LEGAL_METROLOGY_AUTHORIZATION_KINDS,
  SUPPORTED_COUNTRIES,
} from "./types";

const CLAUSE_NUMBER =
  /§|\bart\.|\bartigo\b|\bartículo\b|\bAnexo\b|\bAnlage\b|\bAnnex\b|\bsection\b|\bclause\b/i;

describe("authorization kinds", () => {
  it("each country's profile kind is in the registry for that country", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const kind = COUNTRY_PROFILES[country].legalMetrologyAuthorization;
      if (kind === null) continue;
      expect(LEGAL_METROLOGY_AUTHORIZATION_REGISTRY[kind].country).toBe(
        country,
      );
      expect(authorizationKindsForCountry(country)).toContain(kind);
    }
  });

  it("every kind lists what the lab may do and keeps OTHER last", () => {
    for (const kind of LEGAL_METROLOGY_AUTHORIZATION_KINDS) {
      expect(
        LEGAL_METROLOGY_AUTHORIZATION_REGISTRY[kind].capabilities.length,
      ).toBeGreaterThan(0);
    }
    expect(authorizationKindsForCountry("PL")).toEqual(["OTHER"]);
    expect(authorizationKindsForCountry("DE")).toEqual([
      "DE_INSTANDSETZER",
      "OTHER",
    ]);
  });

  it("the German repairer and the US service agency carry their reminders", () => {
    expect(
      LEGAL_METROLOGY_AUTHORIZATION_REGISTRY.DE_INSTANDSETZER.reminders,
    ).toEqual(["reverify_after_repair"]);
    expect(LEGAL_METROLOGY_AUTHORIZATION_REGISTRY.US_RSA.reminders).toEqual([
      "placed_in_service_report",
    ]);
    expect(
      LEGAL_METROLOGY_AUTHORIZATION_REGISTRY.US_RSA.maxValidityMonths,
    ).toBe(12);
  });
});

describe("interval presets", () => {
  it("ids are unique and every supported country has one default for scales", () => {
    const ids = LEGAL_INTERVAL_PRESETS.map((preset) => preset.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const country of SUPPORTED_COUNTRIES) {
      const defaults = legalIntervalPresetsFor(country, "nawi").filter(
        (preset) => preset.isDefault,
      );
      expect(defaults, country).toHaveLength(1);
    }
  });

  it("each category has at most one default per country", () => {
    const seen = new Map<string, number>();
    for (const preset of LEGAL_INTERVAL_PRESETS) {
      if (!preset.isDefault) continue;
      const key = `${preset.country}.${preset.category}`;
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    for (const count of seen.values()) expect(count).toBe(1);
  });

  it("every preset names its source without a clause or article number", () => {
    for (const preset of LEGAL_INTERVAL_PRESETS) {
      expect(preset.source.title.length, preset.id).toBeGreaterThan(0);
      expect(preset.source.title, preset.id).not.toMatch(CLAUSE_NUMBER);
      if (preset.source.url)
        expect(isSafeReferenceUrl(preset.source.url)).toBe(true);
      if (preset.rule.kind === "window") {
        expect(isValidWindowSet(preset.rule.windows)).toBe(true);
      }
    }
    for (const kind of LEGAL_METROLOGY_AUTHORIZATION_KINDS) {
      expect(
        LEGAL_METROLOGY_AUTHORIZATION_REGISTRY[kind].source.title,
      ).not.toMatch(CLAUSE_NUMBER);
    }
  });

  it("countries without a legal due date use the no-date rule", () => {
    for (const country of ["NL", "GB", "IE", "US"]) {
      const preset = legalIntervalPresetsFor(country, "nawi").find(
        (p) => p.isDefault,
      );
      expect(preset?.rule.kind, country).toBe("not_nationally_fixed");
    }
  });

  it("medium and low confidence rules ask to confirm with the authority", () => {
    expect(
      suggestLegalInterval({ country: "AT", assetTypeSlug: "balanca-digital" }),
    ).toMatchObject({ confirmWithAuthority: true });
    expect(
      suggestLegalInterval({ country: "PL", assetTypeSlug: "balanca-digital" }),
    ).toMatchObject({ confirmWithAuthority: true });
    expect(
      suggestLegalInterval({ country: "DE", assetTypeSlug: "balanca-digital" }),
    ).toMatchObject({ confirmWithAuthority: false });
  });
});

describe("suggestLegalInterval", () => {
  it("maps asset types to categories", () => {
    expect(legalInstrumentCategoryForAssetType("balanca-digital")).toBe("nawi");
    expect(legalInstrumentCategoryForAssetType("peso-padrao")).toBe("weights");
    expect(legalInstrumentCategoryForAssetType("paquimetro")).toBeNull();
    expect(legalInstrumentCategoryForAssetType(null)).toBeNull();
  });

  it("returns nothing for an unknown country or instrument", () => {
    expect(
      suggestLegalInterval({ country: "JP", assetTypeSlug: "balanca-digital" }),
    ).toBeNull();
    expect(
      suggestLegalInterval({ country: "DE", assetTypeSlug: "paquimetro" }),
    ).toBeNull();
    expect(
      suggestLegalInterval({ country: "FR", assetTypeSlug: "peso-padrao" }),
    ).toBeNull();
  });

  it("Mexico: annual only for an approved model ten years old or less", () => {
    const base = { country: "MX", assetTypeSlug: "balanca-digital" };
    expect(
      suggestLegalInterval({
        ...base,
        hasModelApproval: true,
        instrumentAgeYears: 10,
      }),
    ).toMatchObject({
      preset: { id: "MX.nawi.annual" },
      reason: "mx_approved_recent",
    });
    expect(
      suggestLegalInterval({
        ...base,
        hasModelApproval: true,
        instrumentAgeYears: 11,
      }),
    ).toMatchObject({
      preset: { id: "MX.nawi.semiannual" },
      reason: "mx_old_or_unapproved",
    });
    expect(
      suggestLegalInterval({
        ...base,
        hasModelApproval: false,
        instrumentAgeYears: 2,
      }),
    ).toMatchObject({
      preset: { id: "MX.nawi.semiannual" },
      reason: "mx_old_or_unapproved",
    });
    expect(
      suggestLegalInterval({ ...base, hasModelApproval: true }),
    ).toMatchObject({
      preset: { id: "MX.nawi.semiannual" },
      reason: "mx_age_unknown",
    });
  });

  it("offers the other presets of the country as alternatives", () => {
    const suggestion = suggestLegalInterval({
      country: "CA",
      assetTypeSlug: "balanca-digital",
    });
    expect(suggestion?.preset.id).toBe("CA.nawi.retail_food");
    expect(suggestion?.alternatives.map((preset) => preset.id)).toContain(
      "CA.nawi.fishing",
    );
    expect(suggestion?.alternatives.map((preset) => preset.id)).not.toContain(
      "CA.nawi.retail_food",
    );
  });
});

describe("model approval kinds", () => {
  it("lists the country's own kinds first, EU certificates for EU members", () => {
    expect(modelApprovalKindsForCountry("BR")[0]).toBe("BR_INMETRO_PAM");
    expect(modelApprovalKindsForCountry("US")[0]).toBe("US_NTEP_CC");
    expect(modelApprovalKindsForCountry("CA")[0]).toBe("CA_NOA");
    expect(modelApprovalKindsForCountry("DE")[0]).toBe("EU_TYPE_EXAMINATION");
    expect(modelApprovalKindsForCountry("GB")[0]).toBe("UK_TYPE_EXAMINATION");
    expect(modelApprovalKindsForCountry("PL").slice(0, 2)).toEqual([
      "EU_TYPE_EXAMINATION",
      "PL_ZATWIERDZENIE_TYPU",
    ]);
  });

  it("leaves out other countries' approvals", () => {
    expect(modelApprovalKindsForCountry("BR")).toEqual([
      "BR_INMETRO_PAM",
      "OIML_CS",
      "OTHER",
    ]);
    expect(modelApprovalKindsForCountry("JP")).toEqual(["OIML_CS", "OTHER"]);
    expect(modelApprovalKindsForCountry("FR")).not.toContain("US_NTEP_CC");
  });

  it("lookups are deep links over https, never a register to scrape", () => {
    for (const kind of MODEL_APPROVAL_KINDS) {
      for (const lookup of MODEL_APPROVAL_REGISTRY[kind].lookups) {
        expect(lookup.url && isSafeReferenceUrl(lookup.url)).toBe(true);
      }
    }
  });

  it("accepts only https links", () => {
    expect(isSafeReferenceUrl("https://www.ncwm.com/ntep-certificates")).toBe(
      true,
    );
    expect(isSafeReferenceUrl("http://example.test")).toBe(false);
    expect(isSafeReferenceUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeReferenceUrl("https://a b")).toBe(false);
  });
});
