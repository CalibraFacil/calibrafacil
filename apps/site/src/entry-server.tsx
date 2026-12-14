import { renderToString } from "react-dom/server";

import type { Locale } from "@calibra-facil/i18n/locales";

import { HomePage, NotFoundPage } from "./app";
import { headTags, type HeadPage } from "./head";
import { activateSiteLocale } from "./i18n";

export type PageId = HeadPage;

export async function render(page: PageId, locale: Locale): Promise<string> {
  await activateSiteLocale(locale);
  return renderToString(page === "not-found" ? <NotFoundPage /> : <HomePage />);
}

export async function renderHead(
  page: PageId,
  locale: Locale,
  siteUrl: string,
): Promise<string> {
  await activateSiteLocale(locale);
  return headTags(page, locale, siteUrl);
}
