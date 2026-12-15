import { describe, expect, it } from "vitest";
import { ACCREDITATION_BODY_CODES } from "./accreditation";
import {
  ACCREDITATION_MARK_RULES,
  GLOBAL_ACI_MARK_TARGET_DATE,
  accreditationBodiesForCountry,
  accreditationBodyRegistry,
  accreditationMarkRules,
  accreditationNumberFitsBody,
  bodyAllowsMarkOnLabels,
  fillMarkLegend,
  markLegendLinesFor,
} from "./accreditation-marks";
import { MRA_FALLBACK_RULES } from "./accreditation-rules";

describe("accreditation body registry", () => {
  it("has mark rules for every body code, each citing a source", () => {
    expect(Object.keys(ACCREDITATION_MARK_RULES).sort()).toEqual(
      [...ACCREDITATION_BODY_CODES].sort(),
    );
    for (const [code, rules] of Object.entries(ACCREDITATION_MARK_RULES)) {
      expect(rules.code, code).toBe(code);
      expect(rules.sources.length, code).toBeGreaterThan(0);
    }
  });

  it("lists every body the international spec names, CALA included", () => {
    const codes = accreditationBodyRegistry().map((entry) => entry.code);
    for (const code of [
      "cgcre",
      "ema",
      "scc",
      "cala",
      "a2la",
      "anab",
      "ias",
      "nvlap",
      "cofrac",
      "ukas",
      "dakks",
      "aa",
      "belac",
      "rva",
      "inab",
      "enac",
      "ipac",
      "accredia",
      "pca",
    ]) {
      expect(codes, code).toContain(code);
    }
  });

  it("marks the bodies whose statements are not verbatim as the mutual-recognition fallback", () => {
    const fallback = accreditationBodyRegistry().filter(
      (entry) => entry.statements === MRA_FALLBACK_RULES,
    );
    expect(fallback.map((entry) => entry.code)).toEqual(
      expect.arrayContaining(["scc", "cala", "belac", "pca", "oaa", "other"]),
    );
    for (const entry of fallback) {
      expect(entry.statements.basis).toBe("mra_fallback");
    }
  });

  it("orders the lab's own country first and keeps other last", () => {
    const list = accreditationBodiesForCountry("CA");
    expect(list.slice(0, 2).map((entry) => entry.code)).toEqual([
      "scc",
      "cala",
    ]);
    expect(list.at(-1)?.code).toBe("other");
    expect(list).toHaveLength(accreditationBodyRegistry().length);
  });

  it("checks the number against the body's format only as a warning, never on free-text bodies", () => {
    expect(accreditationNumberFitsBody("cofrac", "2-5904")).toBe(true);
    expect(accreditationNumberFitsBody("cofrac", "5904")).toBe(false);
    expect(accreditationNumberFitsBody("dakks", "D-K-12345-01-00")).toBe(true);
    expect(accreditationNumberFitsBody("enac", "45/LC10.025")).toBe(true);
    expect(accreditationNumberFitsBody("inab", "186C")).toBe(true);
    expect(accreditationNumberFitsBody("pca", "AP 082")).toBe(true);
    expect(accreditationNumberFitsBody("cgcre", "CAL 0123")).toBe(true);
    expect(accreditationNumberFitsBody("cgcre", "0123")).toBe(true);
    expect(accreditationNumberFitsBody("ema", "M-245")).toBe(true);
    expect(accreditationNumberFitsBody("scc", "anything")).toBe(true);
    expect(accreditationNumberFitsBody("ukas", "")).toBe(true);
  });

  it("forbids the mark on labels only where the body says so", () => {
    expect(bodyAllowsMarkOnLabels("aa")).toBe(false);
    expect(bodyAllowsMarkOnLabels("cgcre")).toBe(true);
    expect(bodyAllowsMarkOnLabels("cofrac")).toBe(true);
    expect(accreditationMarkRules("ema").onLabels).toBe("unknown");
    for (const rules of Object.values(ACCREDITATION_MARK_RULES)) {
      expect(rules.combinedMarkOnLabels).toBe("forbidden");
      expect(rules.combinedMarkNeedsAuthorization).toBe(true);
    }
  });

  it("prints ema's legend once per accreditation, with the date as year-month-day", () => {
    const lines = markLegendLinesFor("ema", "es-MX");
    expect(lines).toHaveLength(1);
    expect(lines[0]?.repeat).toBe("per_accreditation");
    expect(
      fillMarkLegend(lines[0]?.text ?? "", {
        number: "M-245",
        grantedAt: "2019-03-14",
      }),
    ).toBe("Número de acreditación N° M-245 Fecha de Acreditación 2019-03-14.");
  });

  it("prints Cofrac's scope line in French on a French certificate and in English otherwise", () => {
    expect(markLegendLinesFor("cofrac", "fr-CA").map((l) => l.text)).toEqual([
      "Portée disponible sur www.cofrac.fr",
    ]);
    expect(markLegendLinesFor("cofrac", "en").map((l) => l.text)).toEqual([
      "Scope available on www.cofrac.fr",
    ]);
  });

  it("names no mutual-recognition mark, which is an uploaded image", () => {
    expect(JSON.stringify(ACCREDITATION_MARK_RULES)).not.toMatch(
      /ILAC MRA|Global ACI MRA Mark/,
    );
    expect(GLOBAL_ACI_MARK_TARGET_DATE).toBe("2027-05-01");
  });

  it("a code the registry does not know falls back to other", () => {
    expect(accreditationMarkRules("nope")).toBe(ACCREDITATION_MARK_RULES.other);
    expect(accreditationMarkRules(undefined)).toBe(
      ACCREDITATION_MARK_RULES.cgcre,
    );
  });
});
