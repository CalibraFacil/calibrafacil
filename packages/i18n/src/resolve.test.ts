import { describe, expect, it } from "vitest";
import { resolveLocale } from "./resolve";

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
