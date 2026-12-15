export const SOURCE_LOCALE = "pt-BR";

export const LOCALES = [
  "pt-BR",
  "en",
  "fr-CA",
  "es",
  "de",
  "fr-FR",
  "it",
  "nl",
  "pl",
  "pt-PT",
] as const;

export type Locale = (typeof LOCALES)[number];

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && LOCALES.some((locale) => locale === value)
  );
}

export const LOCALE_NAMES = {
  "pt-BR": "Português (Brasil)",
  en: "English",
  "fr-CA": "Français (Canada)",
  es: "Español",
  de: "Deutsch",
  "fr-FR": "Français (France)",
  it: "Italiano",
  nl: "Nederlands",
  pl: "Polski",
  "pt-PT": "Português (Portugal)",
} as const satisfies Record<Locale, string>;

export const LANGUAGE_DEFAULTS: Readonly<Record<string, Locale>> = {
  pt: "pt-BR",
  en: "en",
  fr: "fr-FR",
  es: "es",
  de: "de",
  it: "it",
  nl: "nl",
  pl: "pl",
};

export const REGION_DEFAULTS: Readonly<Record<string, Locale>> = {
  "pt-ao": "pt-PT",
  "pt-cv": "pt-PT",
  "pt-gw": "pt-PT",
  "pt-mo": "pt-PT",
  "pt-mz": "pt-PT",
  "pt-st": "pt-PT",
  "pt-tl": "pt-PT",
  "pt-ch": "pt-PT",
  "pt-lu": "pt-PT",
};

export const FALLBACK_LOCALES = {
  "pt-BR": [],
  en: [],
  "fr-CA": ["en"],
  es: ["en"],
  de: ["en"],
  "fr-FR": ["fr-CA", "en"],
  it: ["en"],
  nl: ["en"],
  pl: ["en"],
  "pt-PT": [],
} as const satisfies Record<Locale, readonly Locale[]>;
