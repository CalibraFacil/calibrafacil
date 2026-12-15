/// <reference types="@calibra-facil/i18n/po" />
import type { Locale } from "@calibra-facil/i18n/locales";

const catalogs = {
  "pt-BR": () => import("./pt-BR.po"),
  en: () => import("./en.po"),
  "fr-CA": () => import("./fr-CA.po"),
  es: () => import("./es.po"),
  de: () => import("./de.po"),
  "fr-FR": () => import("./fr-FR.po"),
  it: () => import("./it.po"),
  nl: () => import("./nl.po"),
  pl: () => import("./pl.po"),
  "pt-PT": () => import("./pt-PT.po"),
} satisfies Record<Locale, unknown>;

export function loadUiCatalog(locale: Locale) {
  return catalogs[locale]();
}
