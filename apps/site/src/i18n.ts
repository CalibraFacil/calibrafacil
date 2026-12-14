/// <reference types="@calibra-facil/i18n/po" />
import { i18n } from "@lingui/core";

import { isLocale, type Locale } from "@calibra-facil/i18n/locales";
import { formatLocaleFor } from "@calibra-facil/i18n/resolve";
import { setFormatLocale } from "@calibra-facil/shared/format";
import { loadUiCatalog } from "@calibra-facil/ui/catalog";

const catalogs = {
  "pt-BR": () => import("./locales/pt-BR.po"),
  en: () => import("./locales/en.po"),
  "fr-CA": () => import("./locales/fr-CA.po"),
  es: () => import("./locales/es.po"),
} satisfies Record<Locale, unknown>;

export const HOME_PATHS = {
  "pt-BR": "/",
  en: "/en/",
  "fr-CA": "/fr/",
  es: "/es/",
} as const satisfies Record<Locale, string>;

export const HREFLANGS = {
  "pt-BR": "pt-BR",
  en: "en",
  "fr-CA": "fr",
  es: "es",
} as const satisfies Record<Locale, string>;

export function pageLocale(): Locale {
  return isLocale(i18n.locale) ? i18n.locale : "pt-BR";
}

export function homePath(): string {
  return HOME_PATHS[pageLocale()];
}

export function documentLocale(): Locale {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : "pt-BR";
}

export async function activateSiteLocale(locale: Locale): Promise<void> {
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
