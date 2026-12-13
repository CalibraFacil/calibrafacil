import type { Locale } from "../locales";

/**
 * The shared vocabulary catalog (`uiText` literals of the shared packages and
 * the strings of `@calibra-facil/i18n` itself). Each app loads it next to its
 * own catalog and `@calibra-facil/ui`'s.
 */
const catalogs = {
  "pt-BR": () => import("./pt-BR.po"),
  en: () => import("./en.po"),
  "fr-CA": () => import("./fr-CA.po"),
  es: () => import("./es.po"),
} satisfies Record<Locale, unknown>;

export function loadVocabularyCatalog(locale: Locale) {
  return catalogs[locale]();
}
