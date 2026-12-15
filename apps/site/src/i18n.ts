/// <reference types="@calibra-facil/i18n/po" />
import { i18n } from "@lingui/core";

import type { Locale } from "@calibra-facil/i18n/locales";
import { formatLocaleFor } from "@calibra-facil/i18n/resolve";
import { setFormatLocale } from "@calibra-facil/shared/format";
import { loadUiCatalog } from "@calibra-facil/ui/catalog";

export const SITE_LOCALES = [
  "pt-BR",
  "en",
  "fr-CA",
  "es",
] as const satisfies readonly Locale[];

export type SiteLocale = (typeof SITE_LOCALES)[number];

function isSiteLocale(value: unknown): value is SiteLocale {
  return SITE_LOCALES.some((locale) => locale === value);
}

const catalogs = {
  "pt-BR": () => import("./locales/pt-BR.po"),
  en: () => import("./locales/en.po"),
  "fr-CA": () => import("./locales/fr-CA.po"),
  es: () => import("./locales/es.po"),
} satisfies Record<SiteLocale, unknown>;

export const HOME_PATHS = {
  "pt-BR": "/",
  en: "/en/",
  "fr-CA": "/fr/",
  es: "/es/",
} as const satisfies Record<SiteLocale, string>;

export const HREFLANGS = {
  "pt-BR": "pt-BR",
  en: "en",
  "fr-CA": "fr",
  es: "es",
} as const satisfies Record<SiteLocale, string>;

export function pageLocale(): SiteLocale {
  return isSiteLocale(i18n.locale) ? i18n.locale : "pt-BR";
}

export function homePath(): string {
  return HOME_PATHS[pageLocale()];
}

export function documentLocale(): SiteLocale {
  const lang = document.documentElement.lang;
  return isSiteLocale(lang) ? lang : "pt-BR";
}

export async function activateSiteLocale(locale: SiteLocale): Promise<void> {
  const [site, ui] = await Promise.all([
    catalogs[locale](),
    loadUiCatalog(locale),
  ]);
  i18n.loadAndActivate({
    locale,
    messages: { ...ui.messages, ...site.messages },
  });
  setFormatLocale(formatLocaleFor(locale));
}
