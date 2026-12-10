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
import { docsBasePath } from "./site";

// Client-side search over the static index exported by
// app/search-index.json/route.ts.
//
// fumadocs' own static client ranks every page by its best-matching *block*,
// whatever the block is, so a page that merely repeats a word (the landing
// page, a long permissions table) outranks the page the word names. This
// client reads the blocks of the index (page title, heading, text) and ranks
// pages by the share of the query they cover and where: lib/search-rank.ts.

const INDEX_URL = `${docsBasePath}/search-index.json`;

let indexPromise: Promise<SearchIndex> | undefined;

async function fetchIndex(): Promise<SearchIndex> {
  const res = await fetch(INDEX_URL);
  if (!res.ok) {
    throw new Error(`failed to fetch the search index (${res.status})`);
  }
  const data: unknown = await res.json();
  return buildIndex(extractBlocks(data));
}

function loadIndex(): Promise<SearchIndex> {
  // A failed fetch is not kept: the next search tries again.
  indexPromise ??= fetchIndex().catch((error: unknown) => {
    indexPromise = undefined;
    throw error;
  });
  return indexPromise;
}

export const docsSearchClient: SearchClient = {
  deps: [],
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
