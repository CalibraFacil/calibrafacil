export const CERTIFICATE_LANGUAGES = ["pt-BR", "en", "fr-CA", "es"] as const;

export type CertificateLanguage = (typeof CERTIFICATE_LANGUAGES)[number];

export const DEFAULT_CERTIFICATE_LANGUAGE: CertificateLanguage = "pt-BR";

export function isCertificateLanguage(
  value: unknown,
): value is CertificateLanguage {
  return CERTIFICATE_LANGUAGES.some((language) => language === value);
}

export function certificateLanguageOrDefault(
  value: unknown,
): CertificateLanguage {
  return isCertificateLanguage(value) ? value : DEFAULT_CERTIFICATE_LANGUAGE;
}

export const CERTIFICATE_LANGUAGE_NAMES: Record<CertificateLanguage, string> = {
  "pt-BR": "Português (Brasil)",
  en: "English",
  "fr-CA": "Français (Canada)",
  es: "Español",
};

export const CERTIFICATE_FORMAT_LOCALES: Record<CertificateLanguage, string> = {
  "pt-BR": "pt-BR",
  en: "en-CA",
  "fr-CA": "fr-CA",
  es: "es",
};

export type CertificateLanguageSource = "job" | "customer" | "laboratory";

export function resolveCertificateLanguageWithSource(choices: {
  job?: unknown;
  customer?: unknown;
  laboratory?: unknown;
}): { language: CertificateLanguage; source: CertificateLanguageSource } {
  if (isCertificateLanguage(choices.job)) {
    return { language: choices.job, source: "job" };
  }
  if (isCertificateLanguage(choices.customer)) {
    return { language: choices.customer, source: "customer" };
  }
  return {
    language: isCertificateLanguage(choices.laboratory)
      ? choices.laboratory
      : DEFAULT_CERTIFICATE_LANGUAGE,
    source: "laboratory",
  };
}

export function resolveCertificateLanguage(choices: {
  job?: unknown;
  customer?: unknown;
  laboratory?: unknown;
}): CertificateLanguage {
  return resolveCertificateLanguageWithSource(choices).language;
}
