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

export function resolveCertificateLanguage(choices: {
  job?: unknown;
  customer?: unknown;
  laboratory?: unknown;
}): CertificateLanguage {
  for (const choice of [choices.job, choices.customer, choices.laboratory]) {
    if (isCertificateLanguage(choice)) return choice;
  }
  return DEFAULT_CERTIFICATE_LANGUAGE;
}
