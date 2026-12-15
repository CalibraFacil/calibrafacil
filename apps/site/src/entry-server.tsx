import { renderToString } from "react-dom/server";

import { HomePage, NotFoundPage } from "./app";
import { headTags, type HeadPage } from "./head";
import { activateSiteLocale, type SiteLocale } from "./i18n";

export type PageId = HeadPage;

export async function render(
  page: PageId,
  locale: SiteLocale,
): Promise<string> {
  await activateSiteLocale(locale);
  return renderToString(page === "not-found" ? <NotFoundPage /> : <HomePage />);
}

export async function renderHead(
  page: PageId,
  locale: SiteLocale,
  siteUrl: string,
): Promise<string> {
  await activateSiteLocale(locale);
  return headTags(page, locale, siteUrl);
}
