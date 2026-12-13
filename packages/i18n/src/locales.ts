/**
 * The languages the lab app and the client portal are offered in.
 *
 * pt-BR is the source language: the text written in the code is the pt-BR
 * text, Lingui extracts it as the message ID, and every other locale is a
 * translation of it. It is also the fallback: a message another catalog has
 * not translated yet shows in pt-BR, never as an ID.
 *
 * `fr-CA` is Canadian French (a laboratory in Montreal runs the product);
 * `es` is Latin American Spanish, one catalog for every Spanish-speaking
 * country. Spanish numbers are written the way the person's region writes
 * them (`formatLocaleOf`), since Mexico writes 1,234.5 and Colombia 1.234,5.
 *
 * The PDF certificate and the e-mails are not translated: they render on the
 * server, which never activates a locale (discussion #416).
 */
export const SOURCE_LOCALE = "pt-BR";

export const LOCALES = ["pt-BR", "en", "fr-CA", "es"] as const;

export type Locale = (typeof LOCALES)[number];

export function isLocale(value: unknown): value is Locale {
  return (
    typeof value === "string" && LOCALES.some((locale) => locale === value)
  );
}

/** Each language named in itself, for the language switch. */
export const LOCALE_NAMES = {
  "pt-BR": "Português (Brasil)",
  en: "English",
  "fr-CA": "Français (Canada)",
  es: "Español",
} as const satisfies Record<Locale, string>;
