import { describe, expect, it } from "vitest";

import {
  CERTIFICATE_FORMAT_LOCALES,
  CERTIFICATE_LANGUAGES,
  certificateLanguageOrDefault,
  certificateLanguageParts,
  certificateLanguageTag,
  isCertificateLanguage,
  resolveCertificateLanguage,
} from "./certificate-language";
import {
  formatCalendarDate,
  formatList,
  formatLocale,
  formatNumber,
  withFormatLocale,
} from "./format";
import {
  formatCoverageFactorValue,
  formatExpandedUncertainty,
  formatOnReportGrid,
  reportGrid,
} from "./measurement-report";

const DAY = "2026-06-26T00:00:00.000Z";

function inLanguage<T>(
  language: keyof typeof CERTIFICATE_FORMAT_LOCALES,
  render: () => T extends PromiseLike<unknown> ? never : T,
): T {
  return withFormatLocale(CERTIFICATE_FORMAT_LOCALES[language], render);
}

describe("certificate languages", () => {
  it("knows exactly its languages, pt-BR first", () => {
    expect(CERTIFICATE_LANGUAGES).toEqual([
      "pt-BR",
      "en",
      "fr-CA",
      "es",
      "es-MX",
      "fr-CA+en",
      "de",
      "de+en",
      "fr-FR",
      "fr-FR+en",
      "it",
      "it+en",
      "nl",
      "nl+en",
      "pl",
      "pl+en",
      "pt-PT",
      "pt-PT+en",
    ]);
    for (const [pair, primary] of [
      ["it+en", "it"],
      ["nl+en", "nl"],
      ["pl+en", "pl"],
      ["pt-PT+en", "pt-PT"],
    ] as const) {
      expect(certificateLanguageParts(pair)).toEqual({
        primary,
        secondary: "en",
      });
    }
    expect(CERTIFICATE_FORMAT_LOCALES["it+en"]).toBe("it-IT");
    expect(CERTIFICATE_FORMAT_LOCALES["nl+en"]).toBe("nl-NL");
    expect(CERTIFICATE_FORMAT_LOCALES["pl+en"]).toBe("pl-PL");
    expect(CERTIFICATE_FORMAT_LOCALES["pt-PT+en"]).toBe("pt-PT");
    expect(certificateLanguageParts("de+en")).toEqual({
      primary: "de",
      secondary: "en",
    });
    expect(certificateLanguageParts("fr-FR+en")).toEqual({
      primary: "fr-FR",
      secondary: "en",
    });
    expect(CERTIFICATE_FORMAT_LOCALES["de+en"]).toBe("de-DE");
    expect(CERTIFICATE_FORMAT_LOCALES["fr-FR+en"]).toBe("fr-FR");
    expect(certificateLanguageParts("fr-CA+en")).toEqual({
      primary: "fr-CA",
      secondary: "en",
    });
    expect(certificateLanguageParts("es-MX")).toEqual({
      primary: "es-MX",
      secondary: null,
    });
    expect(certificateLanguageTag("fr-CA+en")).toBe("fr-CA");
    expect(CERTIFICATE_FORMAT_LOCALES["fr-CA+en"]).toBe("fr-CA");
    expect(isCertificateLanguage("en")).toBe(true);
    expect(isCertificateLanguage("fr")).toBe(false);
    expect(certificateLanguageOrDefault(undefined)).toBe("pt-BR");
    expect(certificateLanguageOrDefault("de")).toBe("de");
    expect(certificateLanguageOrDefault("it")).toBe("it");
    expect(certificateLanguageOrDefault("pt")).toBe("pt-BR");
    expect(certificateLanguageOrDefault("ja")).toBe("pt-BR");
    expect(certificateLanguageOrDefault("es")).toBe("es");
  });

  it("resolves job, then customer, then laboratory, then pt-BR", () => {
    expect(
      resolveCertificateLanguage({
        job: "es",
        customer: "en",
        laboratory: "fr-CA",
      }),
    ).toBe("es");
    expect(
      resolveCertificateLanguage({
        job: null,
        customer: "en",
        laboratory: "fr-CA",
      }),
    ).toBe("en");
    expect(
      resolveCertificateLanguage({
        job: null,
        customer: null,
        laboratory: "fr-CA",
      }),
    ).toBe("fr-CA");
    expect(resolveCertificateLanguage({})).toBe("pt-BR");
    expect(
      resolveCertificateLanguage({
        job: "ja",
        customer: null,
        laboratory: "en",
      }),
    ).toBe("en");
  });

  it("the decimal separator follows the language; the digits do not", () => {
    const grid = reportGrid(0.04213);
    const row = (language: keyof typeof CERTIFICATE_FORMAT_LOCALES) =>
      inLanguage(language, () => [
        formatOnReportGrid(1001.6234, grid),
        formatExpandedUncertainty(0.04213),
        formatCoverageFactorValue(2.179),
        formatNumber(1013.25, { maxDecimals: 1 }),
      ]);
    expect(row("pt-BR")).toEqual(["1001,623", "0,042", "2,18", "1.013,3"]);
    expect(row("en")).toEqual(["1001.623", "0.042", "2.18", "1,013.3"]);
    expect(row("fr-CA")).toEqual(["1001,623", "0,042", "2,18", "1\u00a0013,3"]);
    expect(row("es")).toEqual(["1001,623", "0,042", "2,18", "1.013,3"]);
    expect(row("es-MX")).toEqual(["1001.623", "0.042", "2.18", "1,013.3"]);
    expect(row("de")).toEqual(["1001,623", "0,042", "2,18", "1.013,3"]);
    expect(row("fr-FR")).toEqual(["1001,623", "0,042", "2,18", "1\u202f013,3"]);
    expect(row("it")).toEqual(["1001,623", "0,042", "2,18", "1.013,3"]);
    expect(row("nl")).toEqual(["1001,623", "0,042", "2,18", "1.013,3"]);
    expect(row("pl")).toEqual(["1001,623", "0,042", "2,18", "1\u00a0013,3"]);
    expect(row("pt-PT")).toEqual(["1001,623", "0,042", "2,18", "1\u00a0013,3"]);
  });

  it("dates: every language but en and fr-CA writes the day first; en and fr-CA write ISO 8601", () => {
    const date = (language: keyof typeof CERTIFICATE_FORMAT_LOCALES) =>
      inLanguage(language, () => formatCalendarDate(DAY));
    expect(date("pt-BR")).toBe("26/06/2026");
    expect(date("en")).toBe("2026-06-26");
    expect(date("fr-CA")).toBe("2026-06-26");
    expect(date("es")).toBe("26/06/2026");
    expect(date("es-MX")).toBe("26/06/2026");
    expect(date("de")).toBe("26.06.2026");
    expect(date("fr-FR")).toBe("26/06/2026");
    expect(date("it")).toBe("26/06/2026");
    expect(date("nl")).toBe("26-06-2026");
    expect(date("pl")).toBe("26.06.2026");
    expect(date("pt-PT")).toBe("26/06/2026");
    expect(
      inLanguage("it", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 giugno 2026");
    expect(
      inLanguage("nl", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 juni 2026");
    expect(
      inLanguage("pl", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 czerwca 2026");
    expect(
      inLanguage("pt-PT", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 de junho de 2026");
    expect(
      inLanguage("de", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26. Juni 2026");
    expect(
      inLanguage("fr-FR", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 juin 2026");
    expect(
      inLanguage("en", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("June 26, 2026");
    expect(
      inLanguage("fr-CA", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 juin 2026");
    expect(
      inLanguage("es", () => formatCalendarDate(DAY, "date-long-natural")),
    ).toBe("26 de junio de 2026");
  });

  it("lists join with each language's conjunction", () => {
    const list = ["A", "B", "C"];
    expect(inLanguage("pt-BR", () => formatList(list))).toBe("A, B e C");
    expect(inLanguage("en", () => formatList(list))).toBe("A, B and C");
    expect(inLanguage("fr-CA", () => formatList(list))).toBe("A, B et C");
    expect(inLanguage("es", () => formatList(list))).toBe("A, B y C");
    expect(inLanguage("de", () => formatList(list))).toBe("A, B und C");
    expect(inLanguage("fr-FR", () => formatList(list))).toBe("A, B et C");
    expect(inLanguage("it", () => formatList(list))).toBe("A, B e C");
    expect(inLanguage("nl", () => formatList(list))).toBe("A, B en C");
    expect(inLanguage("pl", () => formatList(list))).toBe("A, B i C");
    expect(inLanguage("pt-PT", () => formatList(list))).toBe("A, B e C");
    expect(inLanguage("pt-BR", () => formatList(["A", "B"]))).toBe("A e B");
  });
});

describe("withFormatLocale", () => {
  it("restores the previous locale, also when the render throws", () => {
    expect(formatLocale()).toBe("pt-BR");
    expect(withFormatLocale("en-CA", () => formatLocale())).toBe("en-CA");
    expect(formatLocale()).toBe("pt-BR");
    expect(() =>
      withFormatLocale("en-CA", () => {
        throw new Error("boom");
      }),
    ).toThrow("boom");
    expect(formatLocale()).toBe("pt-BR");
  });

  it("refuses an async render, whose awaits would resume outside the scope", () => {
    const asyncRender: () => never = Reflect.get(
      { render: async () => 1 },
      "render",
    );
    expect(() => withFormatLocale("en-CA", asyncRender)).toThrow(
      "withFormatLocale takes a synchronous render",
    );
    expect(formatLocale()).toBe("pt-BR");
  });
});
