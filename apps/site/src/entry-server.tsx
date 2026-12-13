import { renderToString } from "react-dom/server";

import type { Locale } from "@calibra-facil/i18n/locales";

import { HomePage, NotFoundPage } from "./app";
import { headTags, type HeadPage } from "./head";
import { activateSiteLocale } from "./i18n";

export type PageId = HeadPage;

/**
 * Static markup for one page in one language, hydrated by main.tsx in the
 * browser. Activates the language first, so it can render the pages of both
 * languages one after the other (scripts/prerender.mjs).
 */
export async function render(page: PageId, locale: Locale): Promise<string> {
  await activateSiteLocale(locale);
  return renderToString(page === "not-found" ? <NotFoundPage /> : <HomePage />);
}

/** The page's localized <head> tags (src/head.ts). */
export async function renderHead(
  page: PageId,
  locale: Locale,
  siteUrl: string,
): Promise<string> {
  await activateSiteLocale(locale);
  return headTags(page, locale, siteUrl);
}
