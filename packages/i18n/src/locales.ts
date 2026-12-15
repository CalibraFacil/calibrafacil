export const SOURCE_LOCALE = "pt-BR";

export const LOCALES = ["pt-BR", "en", "fr-CA", "es", "de", "fr-FR"] as const;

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
} as const satisfies Record<Locale, string>;

export const LANGUAGE_DEFAULTS: Readonly<Record<string, Locale>> = {
  pt: "pt-BR",
  en: "en",
  fr: "fr-FR",
  es: "es",
  de: "de",
};

export const FALLBACK_LOCALES = {
  "pt-BR": [],
  en: [],
  "fr-CA": ["en"],
  es: ["en"],
  de: ["en"],
  "fr-FR": ["fr-CA", "en"],
} as const satisfies Record<Locale, readonly Locale[]>;
