import { isCertificateLanguage } from "./certificate-language";
import { getCountryProfile, normalizeCountryCode } from "./country";
import {
  DEFAULT_DOCUMENT_LANGUAGE,
  documentLanguageOfCertificate,
  isDocumentLanguage,
  type DocumentLanguage,
} from "./document-language";

export function countryDocumentLanguage(
  country: string | null | undefined,
): DocumentLanguage {
  if (normalizeCountryCode(country) === null) return DEFAULT_DOCUMENT_LANGUAGE;
  const { uiLocale, uiLocaleTarget } = getCountryProfile(country).defaults;
  if (isDocumentLanguage(uiLocaleTarget)) return uiLocaleTarget;
  return uiLocale ?? "en";
}

export type DocumentLanguageSource = "customer" | "laboratory" | "country";

export function resolveDocumentLanguageWithSource(choices: {
  customerCertificateLanguage?: unknown;
  labCertificateLanguage?: unknown;
  labCountry?: string | null;
}): { language: DocumentLanguage; source: DocumentLanguageSource } {
  if (isCertificateLanguage(choices.customerCertificateLanguage)) {
    return {
      language: documentLanguageOfCertificate(
        choices.customerCertificateLanguage,
      ),
      source: "customer",
    };
  }
  const lab = choices.labCertificateLanguage;
  const countryDefault = getCountryProfile(choices.labCountry).defaults
    .certificateLanguage;
  if (isCertificateLanguage(lab) && lab !== "pt-BR" && lab !== countryDefault) {
    return {
      language: documentLanguageOfCertificate(lab),
      source: "laboratory",
    };
  }
  return {
    language: countryDocumentLanguage(choices.labCountry),
    source: "country",
  };
}

export function resolveDocumentLanguage(
  choices: Parameters<typeof resolveDocumentLanguageWithSource>[0],
): DocumentLanguage {
  return resolveDocumentLanguageWithSource(choices).language;
}
