import { describe, expect, it } from "vitest";
import { CERTIFICATE_LANGUAGES } from "./certificate-language";
import { SUPPORTED_COUNTRIES } from "./country";
import {
  DOCUMENT_LANGUAGES,
  documentFormatLocale,
  documentLanguageOfCertificate,
  documentTextLanguage,
} from "./document-language";
import {
  countryDocumentLanguage,
  resolveDocumentLanguageWithSource,
} from "./document-language-resolution";

describe("document languages", () => {
  it("covers every certificate language through its first language", () => {
    for (const language of CERTIFICATE_LANGUAGES) {
      expect(DOCUMENT_LANGUAGES).toContain(
        documentLanguageOfCertificate(language),
      );
    }
    expect(documentLanguageOfCertificate("fr-CA+en")).toBe("fr-CA");
    expect(documentLanguageOfCertificate("de+en")).toBe("de");
    expect(documentLanguageOfCertificate("fr-FR+en")).toBe("fr-FR");
    expect(documentLanguageOfCertificate("it+en")).toBe("it");
    expect(documentLanguageOfCertificate("nl")).toBe("nl");
    expect(documentLanguageOfCertificate("pl+en")).toBe("pl");
    expect(documentLanguageOfCertificate("pt-PT+en")).toBe("pt-PT");
    expect(documentLanguageOfCertificate("xx")).toBe("pt-BR");
  });

  it("writes Mexican documents with the Spanish text", () => {
    expect(documentTextLanguage("es-MX")).toBe("es");
    expect(documentTextLanguage("pt-PT")).toBe("pt-PT");
  });

  it("reads each supported country's default from the registry", () => {
    expect(
      Object.fromEntries(
        SUPPORTED_COUNTRIES.map((country) => [
          country,
          countryDocumentLanguage(country),
        ]),
      ),
    ).toEqual({
      BR: "pt-BR",
      MX: "es-MX",
      CA: "en",
      US: "en",
      FR: "fr-FR",
      GB: "en",
      DE: "de",
      ES: "es",
      BE: "nl",
      AT: "de",
      NL: "nl",
      IT: "it",
      PT: "pt-PT",
      IE: "en",
      PL: "pl",
    });
    expect(countryDocumentLanguage(null)).toBe("pt-BR");
    expect(countryDocumentLanguage("JP")).toBe("en");
  });
});

describe("resolveDocumentLanguageWithSource", () => {
  it("follows the customer's certificate language first", () => {
    expect(
      resolveDocumentLanguageWithSource({
        customerCertificateLanguage: "fr-CA+en",
        labCertificateLanguage: "en",
        labCountry: "CA",
      }),
    ).toEqual({ language: "fr-CA", source: "customer" });
  });

  it("keeps a Brazilian laboratory with no choices in pt-BR, as before", () => {
    expect(
      resolveDocumentLanguageWithSource({
        customerCertificateLanguage: null,
        labCertificateLanguage: "pt-BR",
        labCountry: "BR",
      }),
    ).toEqual({ language: "pt-BR", source: "country" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "pt-BR",
        labCountry: null,
      }).language,
    ).toBe("pt-BR");
  });

  it("follows a certificate language the laboratory chose", () => {
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "fr-CA",
        labCountry: "CA",
      }),
    ).toEqual({ language: "fr-CA", source: "laboratory" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "en",
        labCountry: "BR",
      }),
    ).toEqual({ language: "en", source: "laboratory" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "en",
        labCountry: "IT",
      }),
    ).toEqual({ language: "en", source: "laboratory" });
  });

  it("reads the country when the laboratory kept the column default or its country's certificate default", () => {
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "pt-BR",
        labCountry: "DE",
      }),
    ).toEqual({ language: "de", source: "country" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "it+en",
        labCountry: "IT",
      }),
    ).toEqual({ language: "it", source: "country" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "pt-PT+en",
        labCountry: "PT",
      }),
    ).toEqual({ language: "pt-PT", source: "country" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: "de+en",
        labCountry: "AT",
      }),
    ).toEqual({ language: "de", source: "country" });
    expect(
      resolveDocumentLanguageWithSource({
        labCertificateLanguage: null,
        labCountry: "PL",
      }),
    ).toEqual({ language: "pl", source: "country" });
  });
});

describe("documentFormatLocale", () => {
  it("formats with the language and the laboratory's region", () => {
    expect(documentFormatLocale("pt-BR", "BR")).toBe("pt-BR");
    expect(documentFormatLocale("en", "BR")).toBe("en-US");
    expect(documentFormatLocale("en", "GB")).toBe("en-GB");
    expect(documentFormatLocale("en", "CA")).toBe("en-CA");
    expect(documentFormatLocale("es", "ES")).toBe("es-ES");
    expect(documentFormatLocale("es", "BR")).toBe("es");
    expect(documentFormatLocale("es-MX", "MX")).toBe("es-MX");
    expect(documentFormatLocale("de", "AT")).toBe("de-AT");
    expect(documentFormatLocale("nl", "BE")).toBe("nl-BE");
    expect(documentFormatLocale("nl", "NL")).toBe("nl-NL");
    expect(documentFormatLocale("pt-PT", "PT")).toBe("pt-PT");
    expect(documentFormatLocale("fr-FR", null)).toBe("fr-FR");
  });
});
