import {
  certificateLanguageParts,
  isCertificateLanguage,
} from "./certificate-language.js";

export const DOCUMENT_LANGUAGES = [
  "pt-BR",
  "en",
  "es",
  "es-MX",
  "fr-CA",
  "fr-FR",
  "de",
  "it",
  "nl",
  "pl",
  "pt-PT",
] as const;

export type DocumentLanguage = (typeof DOCUMENT_LANGUAGES)[number];

export type DocumentTextLanguage = Exclude<DocumentLanguage, "es-MX">;

export const DEFAULT_DOCUMENT_LANGUAGE: DocumentLanguage = "pt-BR";

export function isDocumentLanguage(value: unknown): value is DocumentLanguage {
  return DOCUMENT_LANGUAGES.some((language) => language === value);
}

export function documentTextLanguage(
  language: DocumentLanguage,
): DocumentTextLanguage {
  return language === "es-MX" ? "es" : language;
}

export function documentLanguageOfCertificate(
  language: unknown,
): DocumentLanguage {
  return isCertificateLanguage(language)
    ? certificateLanguageParts(language).primary
    : DEFAULT_DOCUMENT_LANGUAGE;
}

const ENGLISH_FORMAT_LOCALES: Partial<Record<string, string>> = {
  CA: "en-CA",
  GB: "en-GB",
  IE: "en-IE",
  US: "en-US",
};

export function documentFormatLocale(
  language: DocumentLanguage,
  labCountry: string | null | undefined,
): string {
  const country = labCountry?.trim().toUpperCase() || "BR";
  switch (language) {
    case "en":
      return ENGLISH_FORMAT_LOCALES[country] ?? "en-US";
    case "es":
      return country === "ES" ? "es-ES" : "es";
    case "de":
      return country === "AT" ? "de-AT" : "de-DE";
    case "nl":
      return country === "BE" ? "nl-BE" : "nl-NL";
    case "it":
      return "it-IT";
    case "pl":
      return "pl-PL";
    default:
      return language;
  }
}
