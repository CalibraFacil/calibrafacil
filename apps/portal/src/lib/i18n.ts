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
} satisfies Record<Locale, unknown>;

/** Every catalog the client portal is made of (docs/architecture/i18n.md). */
export const catalogLoaders: readonly CatalogLoader[] = [
  loadVocabularyCatalog,
  loadUiCatalog,
  (locale) => portalCatalogs[locale](),
];
