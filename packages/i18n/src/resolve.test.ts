import { describe, expect, it } from "vitest";
import { FALLBACK_LOCALES, LOCALES, LOCALE_NAMES } from "./locales";
import { formatLocaleFor, resolveLocale } from "./resolve";

describe("resolveLocale", () => {
  it("keeps the language the person chose", () => {
    expect(resolveLocale({ stored: "en", languages: ["pt-BR"] })).toBe("en");
    expect(resolveLocale({ stored: "pt-BR", languages: ["en-US"] })).toBe(
      "pt-BR",
    );
  });

  it("ignores a stored value this build does not offer", () => {
    expect(resolveLocale({ stored: "ja", languages: ["en-GB"] })).toBe("en");
  });

  it("takes the first browser language it offers, by tag then by language", () => {
    expect(resolveLocale({ languages: ["en-CA", "fr-CA"] })).toBe("en");
    expect(resolveLocale({ languages: ["ja-JP", "EN"] })).toBe("en");
    expect(resolveLocale({ languages: ["it-IT", "EN"] })).toBe("it");
    expect(resolveLocale({ languages: ["fr-CA", "pt-BR", "en"] })).toBe(
      "fr-CA",
    );
  });

  it("reads Canadian French as fr-CA, every other French as fr-FR, every German as de and every Spanish as es", () => {
    expect(resolveLocale({ languages: ["fr-CA"] })).toBe("fr-CA");
    expect(resolveLocale({ languages: ["FR-ca"] })).toBe("fr-CA");
    for (const tag of ["fr", "fr-FR", "fr-BE", "fr-CH", "fr-LU", "FR-fr"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("fr-FR");
    }
    for (const tag of ["de", "de-DE", "de-AT", "de-CH", "DE-at"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("de");
    }
    expect(resolveLocale({ languages: ["fr-CA", "fr-FR"] })).toBe("fr-CA");
    expect(resolveLocale({ languages: ["fr", "fr-CA"] })).toBe("fr-FR");
    for (const tag of ["es", "es-MX", "es-CO", "es-CL", "es-419", "es-ES"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("es");
    }
    expect(resolveLocale({ stored: "es", languages: ["fr-CA"] })).toBe("es");
  });

  it("reads every Italian as it, every Dutch as nl and every Polish as pl", () => {
    for (const tag of ["it", "it-IT", "it-CH", "IT-it"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("it");
    }
    for (const tag of ["nl", "nl-NL", "nl-BE", "NL-be"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("nl");
    }
    for (const tag of ["pl", "pl-PL", "PL-pl"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("pl");
    }
  });

  it("reads Portugal and the other European-norm countries as pt-PT, Brazil and a bare pt as pt-BR", () => {
    for (const tag of ["pt-PT", "PT-pt", "pt-AO", "pt-MZ", "pt-CV", "pt-LU"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("pt-PT");
    }
    for (const tag of ["pt", "pt-BR", "PT-br"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("pt-BR");
    }
    expect(resolveLocale({ stored: "pt-BR", languages: ["pt-PT"] })).toBe(
      "pt-BR",
    );
  });

  it("falls back to pt-BR", () => {
    expect(resolveLocale({})).toBe("pt-BR");
    expect(resolveLocale({ stored: null, languages: ["ja-JP", ""] })).toBe(
      "pt-BR",
    );
  });
});

describe("formatLocaleFor", () => {
  it("writes numbers in the UI locale itself, except Spanish", () => {
    expect(formatLocaleFor("pt-BR", ["es-CO"])).toBe("pt-BR");
    expect(formatLocaleFor("en", ["en-GB"])).toBe("en");
    expect(formatLocaleFor("fr-CA", ["fr-FR"])).toBe("fr-CA");
    expect(formatLocaleFor("fr-FR", ["fr-CA"])).toBe("fr-FR");
    expect(formatLocaleFor("de", ["de-AT"])).toBe("de");
    expect(formatLocaleFor("it", ["it-CH"])).toBe("it");
    expect(formatLocaleFor("nl", ["nl-BE"])).toBe("nl");
    expect(formatLocaleFor("pl", [])).toBe("pl");
    expect(formatLocaleFor("pt-PT", ["pt-BR"])).toBe("pt-PT");
  });

  it("writes Spanish the way the browser's Spanish region does", () => {
    expect(formatLocaleFor("es", ["es-CO", "es-MX"])).toBe("es-CO");
    expect(formatLocaleFor("es", ["en-US", "es-cl"])).toBe("es-CL");
    expect(formatLocaleFor("es", ["es-MX"])).toBe("es-MX");
    expect(formatLocaleFor("es", ["es-419"])).toBe("es-419");
  });

  it("falls back to Latin American Spanish without a Spanish region", () => {
    expect(formatLocaleFor("es", [])).toBe("es-419");
    expect(formatLocaleFor("es", ["es", "pt-BR", "not a tag"])).toBe("es-419");
  });
});

describe("FALLBACK_LOCALES", () => {
  it("never falls back to Portuguese text for a language that is not Portuguese", () => {
    for (const locale of LOCALES) {
      const chain = FALLBACK_LOCALES[locale];
      expect(chain, locale).not.toContain("pt-BR");
      expect(chain, locale).not.toContain(locale);
    }
    expect(FALLBACK_LOCALES["fr-FR"]).toEqual(["fr-CA", "en"]);
    expect(FALLBACK_LOCALES.de).toEqual(["en"]);
    expect(FALLBACK_LOCALES.it).toEqual(["en"]);
    expect(FALLBACK_LOCALES.nl).toEqual(["en"]);
    expect(FALLBACK_LOCALES.pl).toEqual(["en"]);
  });

  it("lets European Portuguese fall back only to the Portuguese source", () => {
    expect(FALLBACK_LOCALES["pt-PT"]).toEqual([]);
  });

  it("names every language in itself", () => {
    expect(LOCALE_NAMES.de).toBe("Deutsch");
    expect(LOCALE_NAMES["fr-FR"]).toBe("Français (France)");
    expect(LOCALE_NAMES.it).toBe("Italiano");
    expect(LOCALE_NAMES.nl).toBe("Nederlands");
    expect(LOCALE_NAMES.pl).toBe("Polski");
    expect(LOCALE_NAMES["pt-PT"]).toBe("Português (Portugal)");
  });
});
