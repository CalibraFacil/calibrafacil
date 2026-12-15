import { describe, expect, it } from "vitest";

import {
  canSweepAlter,
  checkRetentionOverride,
  effectiveRetentionYears,
  getPrivacyProfile,
  marketingDecision,
  PRIVACY_PROFILES,
  privacyOfficerRequired,
  PRODUCT_MINIMUM_REGULATED_YEARS,
  RECORD_CLASS_INFO,
  requestDueAt,
  RETENTION_RECORD_CLASSES,
  retentionDueBefore,
  retentionMinimum,
} from "./privacy";
import { SUPPORTED_COUNTRIES } from "./types";

const CLAUSE_NUMBER =
  /§|\bart\.|\bartigo\b|\bartículo\b|\barticle\b|\bAnexo\b|\bAnlage\b|\bAnnex\b|\bsection\b|\bclause\b|\bs\.\d/i;

describe("privacy profiles", () => {
  it("every supported country has a profile for itself", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      expect(PRIVACY_PROFILES[country].country).toBe(country);
    }
  });

  it("every record class of every country has a default with a source, and the source title names no clause or article", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const profile = PRIVACY_PROFILES[country];
      expect(profile.source.title.length).toBeGreaterThan(0);
      for (const recordClass of RETENTION_RECORD_CLASSES) {
        const entry = profile.retention[recordClass];
        const label = `${country}.${recordClass}`;
        expect(entry.years, label).toBeGreaterThan(0);
        expect(entry.source.title.length, label).toBeGreaterThan(0);
        expect(entry.source.note.length, label).toBeGreaterThan(0);
        expect(entry.source.title, label).not.toMatch(CLAUSE_NUMBER);
        if (entry.source.url)
          expect(entry.source.url, label).toMatch(/^https:\/\//);
        if (entry.legalMinimumYears !== null) {
          expect(entry.years, label).toBeGreaterThanOrEqual(
            entry.legalMinimumYears,
          );
        }
      }
    }
  });

  it("billing records default to the country's tax period", () => {
    const years = Object.fromEntries(
      SUPPORTED_COUNTRIES.map((country) => [
        country,
        PRIVACY_PROFILES[country].retention.billing_documents.years,
      ]),
    );
    expect(years).toEqual({
      BR: 5,
      MX: 5,
      CA: 6,
      US: 7,
      FR: 10,
      GB: 6,
      DE: 8,
      ES: 6,
      BE: 7,
      AT: 7,
      NL: 7,
      IT: 10,
      PT: 10,
      IE: 6,
      PL: 5,
    });
  });

  it("technical records default to the longer of ten years and the tax period", () => {
    for (const country of SUPPORTED_COUNTRIES) {
      const profile = PRIVACY_PROFILES[country];
      expect(profile.retention.calibration_records.years).toBe(
        Math.max(10, profile.retention.billing_documents.years),
      );
      expect(profile.retention.audit_trail.years).toBe(
        profile.retention.calibration_records.years,
      );
    }
  });

  it("an unknown country falls back to a conservative profile", () => {
    const profile = getPrivacyProfile("JP");
    expect(profile.retention.billing_documents.years).toBe(10);
    expect(profile.confidence).toBe("low");
  });
});

describe("record classes", () => {
  it("regulated classes are only reported, never altered by the sweep", () => {
    for (const recordClass of RETENTION_RECORD_CLASSES) {
      const info = RECORD_CLASS_INFO[recordClass];
      if (info.regulated) {
        expect(info.sweepAction, recordClass).toBe("report");
        expect(canSweepAlter(recordClass), recordClass).toBe(false);
      }
    }
    expect(RECORD_CLASS_INFO.calibration_records.regulated).toBe(true);
    expect(RECORD_CLASS_INFO.billing_documents.regulated).toBe(true);
    expect(RECORD_CLASS_INFO.audit_trail.regulated).toBe(true);
    expect(canSweepAlter("customer_contacts")).toBe(true);
    expect(canSweepAlter("portal_accounts")).toBe(true);
  });
});

describe("lab overrides", () => {
  it("cannot shorten a legally fixed minimum", () => {
    expect(checkRetentionOverride("DE", "billing_documents", 7)).toEqual({
      ok: false,
      reason: "below_minimum",
      minimumYears: 8,
    });
    expect(checkRetentionOverride("DE", "billing_documents", 12)).toEqual({
      ok: true,
    });
    expect(checkRetentionOverride("DE", "quotes", 5)).toMatchObject({
      ok: false,
      minimumYears: 6,
    });
  });

  it("regulated records keep the product floor where the law fixes none", () => {
    expect(
      retentionMinimum(
        "calibration_records",
        PRIVACY_PROFILES.BR.retention.calibration_records,
      ),
    ).toEqual({ years: PRODUCT_MINIMUM_REGULATED_YEARS, kind: "product" });
    expect(
      checkRetentionOverride("BR", "calibration_records", 4),
    ).toMatchObject({ ok: false, minimumYears: 5 });
    expect(
      retentionMinimum(
        "billing_documents",
        PRIVACY_PROFILES.FR.retention.billing_documents,
      ),
    ).toEqual({ years: 10, kind: "legal" });
  });

  it("classes without a minimum accept any whole number of years in range", () => {
    expect(checkRetentionOverride("FR", "customer_contacts", 1)).toEqual({
      ok: true,
    });
    expect(checkRetentionOverride("FR", "customer_contacts", 0)).toMatchObject({
      ok: false,
      reason: "out_of_range",
    });
    expect(
      checkRetentionOverride("FR", "customer_contacts", 2.5),
    ).toMatchObject({ ok: false, reason: "out_of_range" });
  });

  it("the effective period never drops below the minimum, even from a stale override", () => {
    expect(effectiveRetentionYears("FR", "billing_documents", 3)).toBe(10);
    expect(effectiveRetentionYears("FR", "billing_documents", null)).toBe(10);
    expect(effectiveRetentionYears("FR", "customer_contacts", 2)).toBe(2);
  });
});

describe("retention clock", () => {
  it("counts whole years back from now, or from the start of a year", () => {
    const now = new Date("2026-12-15T10:00:00Z");
    expect(retentionDueBefore(now, 5, "record_date").toISOString()).toBe(
      "2021-12-15T10:00:00.000Z",
    );
    expect(retentionDueBefore(now, 5, "end_of_year").toISOString()).toBe(
      "2021-01-01T00:00:00.000Z",
    );
  });
});

describe("marketing", () => {
  const now = new Date("2026-12-15T00:00:00Z");

  it("needs consent where the country is opt-in, and only an objection stops it where it is opt-out", () => {
    const silent = { status: null, basis: null, recordedAt: null };
    expect(marketingDecision("PL", silent, now)).toEqual({
      allowed: false,
      reason: "no_consent",
    });
    expect(marketingDecision("FR", silent, now)).toEqual({
      allowed: true,
      reason: "not_objected",
    });
    expect(
      marketingDecision(
        "FR",
        { status: "withdrawn", basis: "consent", recordedAt: now },
        now,
      ),
    ).toEqual({ allowed: false, reason: "withdrawn" });
  });

  it("the existing-customer exception counts only where the country has it", () => {
    const state = {
      status: "granted" as const,
      basis: "existing_customer" as const,
      recordedAt: now,
    };
    expect(marketingDecision("DE", state, now).allowed).toBe(true);
    expect(marketingDecision("PL", state, now).allowed).toBe(false);
  });

  it("Canadian implied consent lapses after its window", () => {
    const purchase = {
      status: "granted" as const,
      basis: "implied_purchase" as const,
      recordedAt: new Date("2024-12-01T00:00:00Z"),
    };
    expect(marketingDecision("CA", purchase, now)).toEqual({
      allowed: false,
      reason: "implied_expired",
    });
    expect(
      marketingDecision(
        "CA",
        { ...purchase, recordedAt: new Date("2026-01-01T00:00:00Z") },
        now,
      ).allowed,
    ).toBe(true);
  });
});

describe("privacy officer and requests", () => {
  it("Quebec must publish its person in charge; the rest of Canada must name one", () => {
    expect(privacyOfficerRequired("CA", "QC")).toEqual({
      required: true,
      published: true,
    });
    expect(privacyOfficerRequired("CA", "CA-QC").published).toBe(true);
    expect(privacyOfficerRequired("CA", "ON")).toEqual({
      required: true,
      published: false,
    });
    expect(privacyOfficerRequired("FR", null).required).toBe(false);
    expect(privacyOfficerRequired("BR", null).required).toBe(true);
  });

  it("Mexico requires an aviso de privacidad", () => {
    expect(PRIVACY_PROFILES.MX.privacyNoticeRequired).toBe(true);
    expect(PRIVACY_PROFILES.FR.privacyNoticeRequired).toBe(false);
  });

  it("a request is due after the country's response window", () => {
    const received = new Date("2026-12-01T00:00:00Z");
    expect(requestDueAt("BR", received).toISOString()).toBe(
      "2026-12-16T00:00:00.000Z",
    );
    expect(requestDueAt("DE", received).toISOString()).toBe(
      "2026-12-31T00:00:00.000Z",
    );
  });
});
