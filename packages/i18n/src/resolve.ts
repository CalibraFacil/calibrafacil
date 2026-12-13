import { LOCALES, SOURCE_LOCALE, isLocale, type Locale } from "./locales";

export type LocaleSignals = {
  /** The language the person chose in the app, if any (local storage). */
  stored?: string | null;
  /** The browser's languages, most preferred first (`navigator.languages`). */
  languages?: readonly string[];
};

/**
 * The locale to start in, resolved once at load: the person's own choice
 * first, then the first browser language this app is offered in (an exact tag,
 * else its language: `en-US` and `en-CA` read as `en`, `pt-PT` as `pt-BR`),
 * then pt-BR.
 */
export function resolveLocale(signals: LocaleSignals): Locale {
  if (isLocale(signals.stored)) return signals.stored;
  for (const tag of signals.languages ?? []) {
    const match = matchLanguageTag(tag);
    if (match) return match;
  }
  return SOURCE_LOCALE;
}

function matchLanguageTag(tag: string): Locale | null {
  const normalized = tag.trim().toLowerCase();
  if (!normalized) return null;
  const exact = LOCALES.find((locale) => locale.toLowerCase() === normalized);
  if (exact) return exact;
  const language = normalized.split("-")[0];
  return (
    LOCALES.find((locale) => locale.toLowerCase().split("-")[0] === language) ??
    null
  );
}
