import {
  docsStrings,
  uiTranslations,
  type DocsStrings,
} from "./translations.ts";
import type { Lang } from "./i18n.ts";

function plural(
  count: number,
  [singular, pluralForm]: [string, string],
): string {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

export type ResultLike = { type: string; external?: boolean };

export function resultsStatus(
  search: string,
  isLoading: boolean,
  failed: boolean,
  items: ReadonlyArray<ResultLike> | null,
  lang: Lang = "pt-BR",
): string {
  const text: DocsStrings = docsStrings[lang];
  if (search.trim() === "") return "";
  if (failed) return text.searchFailed;
  if (isLoading || items === null) return text.searching;
  if (items.length === 0) return uiTranslations[lang].searchNoResult;
  const pages = items.filter(
    (item) => item.type === "page" && item.external !== true,
  ).length;
  const links = items.filter(
    (item) => item.type === "page" && item.external === true,
  ).length;
  const excerpts = items.length - pages - links;
  const parts: string[] = [];
  if (pages > 0 || links === 0) parts.push(plural(pages, text.page));
  if (links > 0) parts.push(plural(links, text.externalLink));
  if (excerpts > 0) parts.push(plural(excerpts, text.excerpt));
  return parts.join(", ");
}

export function destinationOf(
  url: string,
  basePath: string,
): { pathname: string; id: string | null } {
  const hash = url.indexOf("#");
  const path = hash === -1 ? url : url.slice(0, hash);
  const anchor = hash === -1 ? "" : url.slice(hash + 1);
  let id: string | null = null;
  if (anchor !== "") {
    try {
      id = decodeURIComponent(anchor);
    } catch {
      id = anchor;
    }
  }
  return { pathname: `${basePath}${path}`.replace(/\/+$/, ""), id };
}

export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, "");
}
