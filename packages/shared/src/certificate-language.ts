export const CERTIFICATE_LANGUAGES = [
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
] as const;

export type CertificateLanguage = (typeof CERTIFICATE_LANGUAGES)[number];

export type CertificateTextLanguage = Exclude<
  CertificateLanguage,
  `${string}+${string}`
>;

const CERTIFICATE_LANGUAGE_PARTS: Record<
  CertificateLanguage,
  | readonly [CertificateTextLanguage]
  | readonly [CertificateTextLanguage, CertificateTextLanguage]
> = {
  "pt-BR": ["pt-BR"],
  en: ["en"],
  "fr-CA": ["fr-CA"],
  es: ["es"],
  "es-MX": ["es-MX"],
  "fr-CA+en": ["fr-CA", "en"],
  de: ["de"],
  "de+en": ["de", "en"],
  "fr-FR": ["fr-FR"],
  "fr-FR+en": ["fr-FR", "en"],
  it: ["it"],
  "it+en": ["it", "en"],
  nl: ["nl"],
  "nl+en": ["nl", "en"],
  pl: ["pl"],
  "pl+en": ["pl", "en"],
  "pt-PT": ["pt-PT"],
  "pt-PT+en": ["pt-PT", "en"],
};

export function certificateLanguageParts(language: CertificateLanguage): {
  primary: CertificateTextLanguage;
  secondary: CertificateTextLanguage | null;
} {
  const [primary, secondary] = CERTIFICATE_LANGUAGE_PARTS[language];
  return { primary, secondary: secondary ?? null };
}

export function certificateLanguageTag(language: CertificateLanguage): string {
  return certificateLanguageParts(language).primary;
}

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
  "es-MX": "Español (México)",
  "fr-CA+en": "Français / English (Canada)",
  de: "Deutsch",
  "de+en": "Deutsch / English",
  "fr-FR": "Français (France)",
  "fr-FR+en": "Français / English (France)",
  it: "Italiano",
  "it+en": "Italiano / English",
  nl: "Nederlands",
  "nl+en": "Nederlands / English",
  pl: "Polski",
  "pl+en": "Polski / English",
  "pt-PT": "Português (Portugal)",
  "pt-PT+en": "Português / English (Portugal)",
};

export const CERTIFICATE_FORMAT_LOCALES: Record<CertificateLanguage, string> = {
  "pt-BR": "pt-BR",
  en: "en-CA",
  "fr-CA": "fr-CA",
  es: "es",
  "es-MX": "es-MX",
  "fr-CA+en": "fr-CA",
  de: "de-DE",
  "de+en": "de-DE",
  "fr-FR": "fr-FR",
  "fr-FR+en": "fr-FR",
  it: "it-IT",
  "it+en": "it-IT",
  nl: "nl-NL",
  "nl+en": "nl-NL",
  pl: "pl-PL",
  "pl+en": "pl-PL",
  "pt-PT": "pt-PT",
  "pt-PT+en": "pt-PT",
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
