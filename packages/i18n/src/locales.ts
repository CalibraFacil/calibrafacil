/**
 * The languages the lab app and the client portal are offered in.
 *
 * pt-BR is the source language: the text written in the code is the pt-BR
 * text, Lingui extracts it as the message ID, and every other locale is a
 * translation of it. It is also the fallback: a message an `en` catalog has
 * not translated yet shows in pt-BR, never as an ID.
 *
 * The PDF certificate and the e-mails are not translated: they render on the
 * server, which never activates a locale (discussion #416).
 */
export const SOURCE_LOCALE = "pt-BR";

export const LOCALES = ["pt-BR", "en"] as const;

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
} as const satisfies Record<Locale, string>;
