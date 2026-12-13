/// <reference types="@calibra-facil/i18n/po" />
import type { Locale } from "@calibra-facil/i18n/locales";

/** `@calibra-facil/ui`'s own catalog; each app loads it next to its own. */
const catalogs = {
  "pt-BR": () => import("./pt-BR.po"),
  en: () => import("./en.po"),
  "fr-CA": () => import("./fr-CA.po"),
  es: () => import("./es.po"),
} satisfies Record<Locale, unknown>;

export function loadUiCatalog(locale: Locale) {
  return catalogs[locale]();
}
