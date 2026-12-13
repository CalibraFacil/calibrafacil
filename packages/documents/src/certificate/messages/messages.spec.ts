import {
  CERTIFICATE_LANGUAGES,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import { describe, expect, it } from "vitest";

import {
  CERTIFICATE_MESSAGES,
  certificateMessages,
  fillMessage,
  messagePlaceholders,
} from "./index.js";
import { ptBR } from "./pt-BR.js";

const SOURCE_KEYS = Object.keys(ptBR).sort();

function sorted(values: string[]): string[] {
  return [...values].sort();
}

describe.each(CERTIFICATE_LANGUAGES)("certificate catalog %s", (language) => {
  const catalog: Record<string, unknown> = {
    ...CERTIFICATE_MESSAGES[language],
  };

  it("has exactly the keys of the pt-BR source", () => {
    expect(Object.keys(catalog).sort()).toEqual(SOURCE_KEYS);
  });

  it.each(SOURCE_KEYS)(
    "%s is a non-empty translation with the source's placeholders",
    (key) => {
      const text = catalog[key];
      const source = Object.getOwnPropertyDescriptor(ptBR, key)?.value;
      expect(typeof text).toBe("string");
      expect(typeof source).toBe("string");
      if (typeof text !== "string" || typeof source !== "string") return;
      expect(text.trim()).not.toBe("");
      expect(sorted(messagePlaceholders(text))).toEqual(
        sorted(messagePlaceholders(source)),
      );
      if (key.endsWith("Prefix")) expect(text.endsWith(" ")).toBe(true);
    },
  );

  it("keeps the symbols and identifiers as written", () => {
    const m = certificateMessages(language);
    expect(m.coverageStudentDof).toContain("k = {k}");
    expect(m.coverageStudentDof).toContain("ν(eff) = {dof}");
    expect(m.coverageInfiniteDof).toContain("ν(eff) = ∞");
    expect(m.traceabilityVerified).toContain("(SI)");
    expect(m.runningHeaderAccredited).toContain("Cgcre");
    expect(m.runningHeaderAccredited).toContain("ABNT NBR ISO/IEC 17025");
    expect(m.declarationCgcreIlacMra).toContain("ILAC");
    expect(m.declarationNotAccredited).toContain("Cgcre/Inmetro");
  });
});

describe("certificate catalogs", () => {
  it("cover every certificate language", () => {
    expect(Object.keys(CERTIFICATE_MESSAGES).sort()).toEqual(
      [...CERTIFICATE_LANGUAGES].sort(),
    );
  });

  it("are translations, not copies of the source (only proper names may match)", () => {
    const SAME_WORD = new Set([
      "placeAndDate",
      "fieldModel",
      "fieldManufacturer",
      "fieldTemperature",
      "fieldMethod",
      "sectionMethod",
      "sectionCustomer",
      "fieldConformityVerdict",
      "fieldDescription",
      "fieldTag",
      "fieldInmetroRegistration",
      "fieldPerformedAt",
      "columnStandardCertificate",
      "columnError",
      "columnPoint",
      "columnCondition",
      "columnPosition",
      "documentTitle",
      "htmlTitle",
      "runningFooterPage",
      "provenanceEngine",
      "provenanceMethod",
      "provenanceResult",
      "fieldVersion",
      "fieldDescription",
      "sectionObservations",
      "pointFallback",
      "conditionFallback",
      "positionFallback",
      "columnIndication",
    ]);
    const others: CertificateLanguage[] = ["en", "fr-CA", "es"];
    for (const language of others) {
      const m = certificateMessages(language);
      const copied = Object.entries(ptBR)
        .filter(
          ([key, text]) =>
            !SAME_WORD.has(key) &&
            Object.getOwnPropertyDescriptor(m, key)?.value === text,
        )
        .map(([key]) => key);
      expect({ language, copied }).toEqual({ language, copied: [] });
    }
  });

  it("pt-BR is the default", () => {
    expect(certificateMessages(undefined)).toBe(ptBR);
    expect(certificateMessages(null)).toBe(ptBR);
  });

  it("fills placeholders and refuses a missing value", () => {
    expect(
      fillMessage("{name} (acreditação {number})", { name: "A", number: 1 }),
    ).toBe("A (acreditação 1)");
    expect(() => fillMessage("k = {k}", {})).toThrow("{k}");
  });
});
