/// <reference types="@calibra-facil/i18n/po" />
import type { CatalogLoader } from "@calibra-facil/i18n/activate";
import { loadVocabularyCatalog } from "@calibra-facil/i18n/catalog";
import type { Locale } from "@calibra-facil/i18n/locales";
import { loadUiCatalog } from "@calibra-facil/ui/catalog";

const portalCatalogs = {
  "pt-BR": () => import("../locales/pt-BR.po"),
  en: () => import("../locales/en.po"),
  "fr-CA": () => import("../locales/fr-CA.po"),
  es: () => import("../locales/es.po"),
  de: () => import("../locales/de.po"),
  "fr-FR": () => import("../locales/fr-FR.po"),
  it: () => import("../locales/it.po"),
  nl: () => import("../locales/nl.po"),
  pl: () => import("../locales/pl.po"),
  "pt-PT": () => import("../locales/pt-PT.po"),
} satisfies Record<Locale, unknown>;

export const catalogLoaders: readonly CatalogLoader[] = [
  loadVocabularyCatalog,
  loadUiCatalog,
  (locale) => portalCatalogs[locale](),
];
