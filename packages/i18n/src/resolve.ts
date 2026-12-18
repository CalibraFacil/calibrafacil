import {
  LANGUAGE_DEFAULTS,
  LOCALES,
  REGION_DEFAULTS,
  SOURCE_LOCALE,
  isLocale,
  type Locale,
} from "./locales";

export type LocaleSignals = {
  stored?: string | null;
  languages?: readonly string[];
};

export function resolveLocale(signals: LocaleSignals): Locale {
  if (isLocale(signals.stored)) return signals.stored;
  for (const tag of signals.languages ?? []) {
    const match = matchLanguageTag(tag);
    if (match) return match;
  }
  return SOURCE_LOCALE;
}

export function matchLanguageTag(tag: string): Locale | null {
  const normalized = tag.trim().toLowerCase();
  if (!normalized) return null;
  const exact = LOCALES.find((locale) => locale.toLowerCase() === normalized);
  if (exact) return exact;
  const [language = "", region] = normalized.split("-");
  if (region) {
    const regional = REGION_DEFAULTS[`${language}-${region}`];
    if (regional) return regional;
  }
  return LANGUAGE_DEFAULTS[language] ?? null;
}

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
