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

export const docsSearchClients: Record<Lang, SearchClient> = {
  "pt-BR": searchClient("pt-BR"),
  en: searchClient("en"),
};
