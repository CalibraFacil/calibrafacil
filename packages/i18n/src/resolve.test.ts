import { describe, expect, it } from "vitest";
import { formatLocaleFor, resolveLocale } from "./resolve";

describe("resolveLocale", () => {
  it("keeps the language the person chose", () => {
    expect(resolveLocale({ stored: "en", languages: ["pt-BR"] })).toBe("en");
    expect(resolveLocale({ stored: "pt-BR", languages: ["en-US"] })).toBe(
      "pt-BR",
    );
  });

  it("ignores a stored value this build does not offer", () => {
    expect(resolveLocale({ stored: "de", languages: ["en-GB"] })).toBe("en");
  });

  it("takes the first browser language it offers, by tag then by language", () => {
    expect(resolveLocale({ languages: ["en-CA", "fr-CA"] })).toBe("en");
    expect(resolveLocale({ languages: ["de-DE", "EN"] })).toBe("en");
    expect(resolveLocale({ languages: ["pt-PT"] })).toBe("pt-BR");
    expect(resolveLocale({ languages: ["fr-CA", "pt-BR", "en"] })).toBe(
      "fr-CA",
    );
  });

  it("reads every French as fr-CA and every Spanish as es", () => {
    for (const tag of ["fr", "fr-FR", "fr-BE", "FR-ca", "fr-CH"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("fr-CA");
    }
    for (const tag of ["es", "es-MX", "es-CO", "es-CL", "es-419", "es-ES"]) {
      expect(resolveLocale({ languages: [tag] })).toBe("es");
    }
    expect(resolveLocale({ stored: "es", languages: ["fr-CA"] })).toBe("es");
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
