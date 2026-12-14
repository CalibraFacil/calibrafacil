export const SOURCE_LOCALE = "pt-BR";

export const LOCALES = ["pt-BR", "en", "fr-CA", "es"] as const;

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
} as const satisfies Record<Locale, string>;
