// What the search dialog says and where it goes, apart from the React that
// shows it, so lib/search-dialog-model.test.ts can run it.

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

/** A result as the model reads it: its kind, and whether its url leaves the docs. */
export type ResultLike = { type: string; external?: boolean };

/**
 * What a screen reader hears when the results change. Nothing is "not found"
 * until a search has answered: while the query waits for its delay or for the
 * index (no results yet), the dialog is searching.
 *
 * The list shows pages, each with the headings and passages that matched, and
 * the cards that lead out of the docs (the guides in the repository): the count
 * says all three ("3 páginas, 1 link externo, 7 trechos"), the way the list
 * reads, instead of one number for rows of different kinds. A card is not a
 * page of the docs and is not counted as one.
 */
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
  // "0 páginas" is only said when there is no link to say instead.
  if (pages > 0 || links === 0) parts.push(plural(pages, text.page));
  if (links > 0) parts.push(plural(links, text.externalLink));
  if (excerpts > 0) parts.push(plural(excerpts, text.excerpt));
  return parts.join(", ");
}

/**
 * Where a result goes: the pathname it is served at (with the base path, no
 * trailing slash) and the id of the heading it names, when it names one.
 * `url` is the index's, relative to the base path: `/calibracao/ativos#anchor`.
 */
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

/** A pathname as `destinationOf` writes it, for comparing with the current one. */
export function normalizePathname(pathname: string): string {
  return pathname.replace(/\/+$/, "");
}
