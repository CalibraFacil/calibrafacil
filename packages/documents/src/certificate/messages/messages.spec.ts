import {
  CERTIFICATE_LANGUAGES,
  certificateLanguageParts,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import { describe, expect, it } from "vitest";

import {
  CERTIFICATE_MESSAGES,
  certificateMessages,
  certificateTextChangedSince,
  fillMessage,
  secondaryCertificateMessages,
  messagePlaceholders,
} from "./index.js";
import { ptBR } from "./pt-BR.js";
import { TEXT_BEFORE_LAYOUT_1_7 } from "./before-layout-1-7.js";

const SOURCE_KEYS = Object.keys(ptBR).sort();

function sorted(values: string[]): string[] {
  return [...values].sort();
}

function keysMatching(
  language: CertificateLanguage,
  pattern: RegExp,
): string[] {
  return Object.entries(certificateMessages(language))
    .filter(
      ([key, text]) =>
        key !== "declarationLegalMetrology" && pattern.test(text),
    )
    .map(([key]) => key);
}

describe.each(CERTIFICATE_LANGUAGES)("certificate catalog %s", (language) => {
  const catalog: Record<string, unknown> = {
    ...certificateMessages(language),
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
  it("cover every language a certificate's text is written in", () => {
    const textLanguages = new Set(
      CERTIFICATE_LANGUAGES.flatMap((language) => {
        const { primary, secondary } = certificateLanguageParts(language);
        return secondary ? [primary, secondary] : [primary];
      }),
    );
    expect(Object.keys(CERTIFICATE_MESSAGES).sort()).toEqual(
      [...textLanguages].sort(),
    );
  });

  it("the bilingual certificate reads French first, English second", () => {
    expect(certificateMessages("fr-CA+en")).toBe(CERTIFICATE_MESSAGES["fr-CA"]);
    expect(secondaryCertificateMessages("fr-CA+en")).toBe(
      CERTIFICATE_MESSAGES.en,
    );
    expect(secondaryCertificateMessages("fr-CA")).toBeNull();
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
      "provenanceModule",
      "fieldVersion",
      "fieldDescription",
      "sectionObservations",
      "pointFallback",
      "conditionFallback",
      "positionFallback",
      "columnIndication",
      "columnMeasuredValue",
      "coverageStatementForTable",
      "distributionTriangular",
      "conformityOutcomePass",
      "conformityOutcomeConditionalPass",
      "conformanceProbabilityAt",
      "conformityListSeparator",
    ]);
    const others: CertificateLanguage[] = [
      "en",
      "fr-CA",
      "es",
      "de",
      "fr-FR",
      "it",
      "nl",
      "pl",
    ];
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

  it("the German and French-of-France pairs read their language first, English second", () => {
    expect(certificateMessages("de+en")).toBe(CERTIFICATE_MESSAGES.de);
    expect(secondaryCertificateMessages("de+en")).toBe(CERTIFICATE_MESSAGES.en);
    expect(certificateMessages("fr-FR+en")).toBe(CERTIFICATE_MESSAGES["fr-FR"]);
    expect(secondaryCertificateMessages("fr-FR+en")).toBe(
      CERTIFICATE_MESSAGES.en,
    );
  });

  it("German says Kalibrierschein and never Eichung for the calibration itself", () => {
    const m = certificateMessages("de");
    expect(m.documentTitle).toBe("Kalibrierschein");
    expect(m.coverageStudentDof).toContain("erweiterte Messunsicherheit");
    expect(m.coverageStudentDof).toContain("Erweiterungsfaktor k = {k}");
    expect(m.coverageProbabilityApproximate).toContain(
      "Überdeckungswahrscheinlichkeit",
    );
    const eichung = Object.entries(m)
      .filter(
        ([key, text]) =>
          key !== "declarationLegalMetrology" && /Eich/.test(text),
      )
      .map(([key]) => key);
    expect(eichung).toEqual([]);
  });

  it("the French of France writes its typography: a no-break space before : and %, none missing before ; ? !", () => {
    const texts = Object.values(certificateMessages("fr-FR"));
    expect(texts.filter((text) => / [:%]/.test(text))).toEqual([]);
    expect(
      texts.filter((text) => /(?:^|[^\u202f])[;?!](?:$|\s)/.test(text)),
    ).toEqual([]);
    expect(texts.filter((text) => text.includes("'"))).toEqual([]);
    expect(certificateMessages("fr-FR").prescribedTranslation).toBe(
      "Traduction\u00a0: {text}",
    );
  });

  it("the Italian, Dutch, Polish and European Portuguese pairs read their language first, English second", () => {
    for (const [pair, primary] of [
      ["it+en", "it"],
      ["nl+en", "nl"],
      ["pl+en", "pl"],
      ["pt-PT+en", "pt-PT"],
    ] as const) {
      expect(certificateMessages(pair)).toBe(CERTIFICATE_MESSAGES[primary]);
      expect(secondaryCertificateMessages(pair)).toBe(CERTIFICATE_MESSAGES.en);
      expect(secondaryCertificateMessages(primary)).toBeNull();
    }
  });

  it("Italian writes ACCREDIA's words and never calls the calibration a verificazione", () => {
    const m = certificateMessages("it");
    expect(m.documentTitle).toBe("Certificato di taratura");
    expect(m.coverageStudentDof).toContain("incertezza estesa");
    expect(m.coverageStudentDof).toContain("fattore di copertura k = {k}");
    expect(m.coverageProbabilityApproximate).toContain(
      "probabilità di copertura",
    );
    expect(m.columnTraceability).toBe("Riferibilità");
    expect(
      keysMatching("it", /verificazion|calibrazion|tracciabilit/i),
    ).toEqual([]);
  });

  it("Dutch writes RvA's words and never calls the calibration an ijking", () => {
    const m = certificateMessages("nl");
    expect(m.documentTitle).toBe("Kalibratiecertificaat");
    expect(m.coverageStudentDof).toContain("uitgebreide meetonzekerheid");
    expect(m.coverageStudentDof).toContain("dekkingsfactor k = {k}");
    expect(m.coverageProbabilityApproximate).toContain(
      "dekkingswaarschijnlijkheid",
    );
    expect(m.columnTraceability).toBe("Herleidbaarheid");
    expect(keysMatching("nl", /\b(?:ge)?ijk|keuring/i)).toEqual([]);
  });

  it("Polish writes the words of PCA and GUM and never calls the calibration legalizacja or sprawdzenie", () => {
    const m = certificateMessages("pl");
    expect(m.documentTitle).toBe("Świadectwo wzorcowania");
    expect(m.coverageStudentDof).toContain("niepewnością rozszerzoną");
    expect(m.coverageStudentDof).toContain("współczynnik rozszerzenia k = {k}");
    expect(m.coverageProbabilityApproximate).toContain(
      "prawdopodobieństwu rozszerzenia",
    );
    expect(m.columnTraceability).toBe("Spójność pomiarowa");
    expect(
      keysMatching("pl", /legalizac|sprawdzeni|sprawdzan|kalibrac/i),
    ).toEqual([]);
  });

  it("European Portuguese writes IPAC's and IPQ's words, not Brazil's", () => {
    const m = certificateMessages("pt-PT");
    expect(m.documentTitle).toBe("Certificado de Calibração");
    expect(m.coverageStudentDof).toContain("incerteza expandida");
    expect(m.coverageStudentDof).toContain("fator de expansão k = {k}");
    expect(m.coverageProbabilityApproximate).toContain(
      "probabilidade de expansão",
    );
    expect(m.columnTraceability).toBe("Rastreabilidade");
    expect(m.fieldHumidity).toBe("Humidade relativa");
    expect(m.fieldReceivedAt).toBe("Receção");
    expect(
      keysMatching(
        "pt-PT",
        /abrangência|\b(?:registro|arquivo|recepção|umidade|endereço|justificativa|controle|contato|escopo)\b/iu,
      ),
    ).toEqual([]);
    const brazilian = Object.entries(ptBR)
      .filter(
        ([key]) => key.startsWith("coverage") || key.startsWith("declaration"),
      )
      .filter(
        ([key, text]) =>
          key !== "declarationResultsScope" &&
          key !== "coverageStatementForTable" &&
          Object.getOwnPropertyDescriptor(m, key)?.value === text,
      )
      .map(([key]) => key);
    expect(brazilian).toEqual([]);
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

describe("the words of certificates frozen before layout 1.7.0", () => {
  it("keep each earlier string, with its placeholders, where 1.7.0 changed it", () => {
    for (const [language, earlier] of Object.entries(TEXT_BEFORE_LAYOUT_1_7)) {
      const current = certificateMessages(
        CERTIFICATE_LANGUAGES.find((candidate) => candidate === language),
      );
      for (const [key, text] of Object.entries(earlier ?? {})) {
        const now = Object.getOwnPropertyDescriptor(current, key)?.value;
        expect(typeof now).toBe("string");
        expect(text).not.toBe(now);
        expect(sorted(messagePlaceholders(text))).toEqual(
          sorted(messagePlaceholders(String(now))),
        );
      }
    }
  });

  it("print the 1.7.0 terms only on a certificate frozen under 1.7.0", () => {
    expect(
      certificateMessages("es", "before-1.7").coverageStudentDof,
    ).toContain("incertidumbre típica combinada");
    expect(certificateMessages("es").coverageStudentDof).toContain(
      "incertidumbre estándar combinada",
    );
    expect(certificateMessages("es-MX", "before-1.7").fieldCapacity).toBe(
      "Capacidad",
    );
    expect(certificateMessages("es-MX").fieldCapacity).toBe("Alcance máximo");
    expect(certificateMessages("pl+en").coverageStudentDof).toContain(
      "niepewności standardowej złożonej",
    );
    expect(certificateMessages("fr-CA+en").fieldCapacity).toBe(
      "Portée maximale",
    );
    expect(certificateMessages("nl", "before-1.7").fieldDivision).toBe(
      "Schaalwaarde",
    );
    expect(certificateMessages("nl").fieldDivision).toBe(
      "Werkelijke afleeseenheid",
    );
    expect(certificateMessages("nl").fieldCapacity).toBe(
      "Maximaal weegvermogen",
    );
    expect(certificateMessages("pt-PT").fieldCapacity).toBe(
      "Capacidade máxima",
    );
    expect(secondaryCertificateMessages("nl+en", "before-1.7")).toBe(
      secondaryCertificateMessages("nl+en"),
    );
  });

  it("mark a certificate as earlier only in a language whose words changed", () => {
    expect(certificateTextChangedSince("es-MX", "before-1.7")).toBe(true);
    expect(certificateTextChangedSince("nl+en", "before-1.7")).toBe(true);
    expect(certificateTextChangedSince("es", "current")).toBe(false);
    for (const language of [
      "pt-BR",
      "en",
      "de",
      "de+en",
      "fr-FR",
      "it",
    ] as const) {
      expect(certificateTextChangedSince(language, "before-1.7")).toBe(false);
    }
  });
});

describe("the German coverage sentences", () => {
  it("put the probability in the dative after entspricht, never after für", () => {
    const m = certificateMessages("de");
    const probability = fillMessage(m.coverageProbabilityApproximate, {
      percent: "95",
    });
    for (const key of [
      "coverageDominantDistribution",
      "coverageDominantPerPoint",
    ] as const) {
      const sentence = fillMessage(m[key], {
        k: "1,65",
        distribution: m.distributionRectangular,
        probability,
      });
      expect(sentence).not.toContain("für einer");
      expect(sentence).toContain(
        "und einer Überdeckungswahrscheinlichkeit von etwa 95 % entspricht.",
      );
    }
  });
});
