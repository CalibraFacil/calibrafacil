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
 * else its language: `en-US` and `en-CA` read as `en`, `pt-PT` as `pt-BR`,
 * `fr`, `fr-FR` and `fr-BE` as `fr-CA`, every `es-*` as `es`), then pt-BR.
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

/** Spanish without a region the browser names: Latin American, "1,234.5". */
export const DEFAULT_SPANISH_FORMAT = "es-419";

function spanishRegionTag(tag: string): string | null {
  try {
    const [canonical] = Intl.getCanonicalLocales(tag.trim());
    if (!canonical) return null;
    const parsed = new Intl.Locale(canonical);
    if (parsed.language !== "es" || !parsed.region) return null;
    const regional = `es-${parsed.region}`;
    return Intl.NumberFormat.supportedLocalesOf([regional]).length > 0
      ? regional
      : null;
  } catch {
    return null;
  }
}

/**
 * The locale numbers and dates are written in for a UI `locale`
 * (`setFormatLocale`). It is the UI locale itself, except for Spanish: one
 * catalog serves every Spanish-speaking country, but they do not write numbers
 * alike (Mexico "1,234.5", Colombia, Chile and Argentina "1.234,5"). So
 * Spanish takes the first Spanish region the browser names (`es-CO`, `es-MX`,
 * `es-ES`), else `es-419`, the Latin American default, which writes as Mexico
 * does. Typed numbers follow the same locale (`@calibra-facil/shared/number-input`),
 * and refuse what could be read two ways.
 */
export function formatLocaleFor(
  locale: Locale,
  languages: readonly string[] = [],
): string {
  if (locale !== "es") return locale;
  for (const tag of languages) {
    const regional = spanishRegionTag(tag);
    if (regional) return regional;
  }
  return DEFAULT_SPANISH_FORMAT;
}
