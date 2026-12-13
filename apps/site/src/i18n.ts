/// <reference types="@calibra-facil/i18n/po" />
import { i18n } from "@lingui/core";

import { isLocale, type Locale } from "@calibra-facil/i18n/locales";
import { formatLocaleFor } from "@calibra-facil/i18n/resolve";
import { setFormatLocale } from "@calibra-facil/shared/format";
import { loadUiCatalog } from "@calibra-facil/ui/catalog";

/*
 * The landing page is published once per language: pt-BR at "/", English at
 * "/en/", Canadian French at "/fr/", Spanish at "/es/". The URL decides the language, never the browser: the prerendered
 * page carries it in <html lang>, and the browser bundle reads it from there
 * (docs/architecture/i18n.md). A production build keeps only message IDs, so
 * the page's catalog and @calibra-facil/ui's (the button's spinner) are loaded
 * before anything renders, pt-BR included.
 */

const catalogs = {
  "pt-BR": () => import("./locales/pt-BR.po"),
  en: () => import("./locales/en.po"),
  "fr-CA": () => import("./locales/fr-CA.po"),
  es: () => import("./locales/es.po"),
} satisfies Record<Locale, unknown>;

/** The page's address in each language, from the site's root. */
export const HOME_PATHS = {
  "pt-BR": "/",
  en: "/en/",
  "fr-CA": "/fr/",
  es: "/es/",
} as const satisfies Record<Locale, string>;

/**
 * The language each page is offered to (hreflang): the whole language for
 * French and Spanish, since every French reader is sent to fr-CA and every
 * Spanish one to es.
 */
export const HREFLANGS = {
  "pt-BR": "pt-BR",
  en: "en",
  "fr-CA": "fr",
  es: "es",
} as const satisfies Record<Locale, string>;

/** The language of the page being rendered. */
export function pageLocale(): Locale {
  return isLocale(i18n.locale) ? i18n.locale : "pt-BR";
}

/** The home page of the language being rendered: "/", "/en/", "/fr/", "/es/". */
export function homePath(): string {
  return HOME_PATHS[pageLocale()];
}

/** The language a prerendered page was published in (its <html lang>). */
export function documentLocale(): Locale {
  const lang = document.documentElement.lang;
  return isLocale(lang) ? lang : "pt-BR";
}

/**
 * Loads the site's catalog and ui's for `locale` and activates it: Lingui's
 * global i18n and the shared number formatters (1,5 in pt-BR and fr-CA, 1.5
 * in en and in Spanish, which the static page writes as es-419 does).
 */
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
