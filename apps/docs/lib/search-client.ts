import { createContentHighlighter } from "fumadocs-core/search";
import type { SortedResult } from "fumadocs-core/search";
import type { SearchClient } from "fumadocs-core/search/client";
import {
  buildIndex,
  extractBlocks,
  dropDuplicateCards,
  highlightPattern,
  rankPages,
  type SearchIndex,
} from "./search-rank";
import { langPrefix, type Lang } from "./i18n";
import { docsBasePath } from "./site";

// Client-side search over the static index of each language, exported by
// app/search-index.json/route.ts (pt-BR) and app/(en)/en/search-index.json.
//
// fumadocs' own static client ranks every page by its best-matching *block*,
// whatever the block is, so a page that merely repeats a word (the landing
// page, a long permissions table) outranks the page the word names. This
// client reads the blocks of the index (page title, heading, text) and ranks
// pages by the share of the query they cover and where: lib/search-rank.ts.

type IndexLoader = () => Promise<SearchIndex>;

function indexLoader(lang: Lang): IndexLoader {
  const url = `${docsBasePath}${langPrefix(lang)}/search-index.json`;
  let indexPromise: Promise<SearchIndex> | undefined;

  async function fetchIndex(): Promise<SearchIndex> {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`failed to fetch the search index (${res.status})`);
    }
    const data: unknown = await res.json();
    return buildIndex(extractBlocks(data));
  }

  return () => {
    // A failed fetch is not kept: the next search tries again.
    indexPromise ??= fetchIndex().catch((error: unknown) => {
      indexPromise = undefined;
      throw error;
    });
    return indexPromise;
  };
}

function searchClient(lang: Lang): SearchClient {
  const loadIndex = indexLoader(lang);
  return {
    deps: [lang],
    async search(query) {
      const index = await loadIndex();
      const pattern = highlightPattern(query, index);
      const highlighter = pattern ? createContentHighlighter(pattern) : null;
      // An accentless query ("servico") still marks "serviço": the pattern
      // matches the text itself, so the marks land on the original characters.
      const highlight = (text: string) =>
        highlighter ? highlighter.highlightMarkdown(text) : text;

      const ranked = dropDuplicateCards(rankPages(index, query));

      const results: SortedResult[] = [];
      for (const { page, blocks } of ranked) {
        results.push({
          id: page.page_id,
          type: "page",
          content: highlight(page.content),
          breadcrumbs: page.breadcrumbs,
          url: page.url,
          ...(page.external && { external: true }),
        });
        for (const block of blocks) {
          results.push({
            id: block.id,
            type: block.type,
            content: highlight(block.content),
            breadcrumbs: block.breadcrumbs,
            url: block.url,
            ...(block.external && { external: true }),
          });
        }
      }
      return results;
    },
  };
}

/** The search of each language, over that language's own index. */
export const docsSearchClients: Record<Lang, SearchClient> = {
  "pt-BR": searchClient("pt-BR"),
  en: searchClient("en"),
};
