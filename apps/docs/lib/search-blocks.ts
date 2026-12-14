import { readFileSync } from "node:fs";
import { join } from "node:path";
import { findPath } from "fumadocs-core/page-tree";
import type { Lang } from "./i18n";
import { isExternal, landingFile, parseLandingCards } from "./landing-cards";
import type { Block } from "./search-rank";
import { source } from "./source";
import { docsStrings } from "./translations";

function isName(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function breadcrumbsOf(pageUrl: string, lang: Lang): string[] {
  const tree = source.getPageTree(lang);
  const path = findPath(
    tree.children,
    (node) => node.type === "page" && node.url === pageUrl,
  );
  if (!path) return [];
  path.pop();
  return [tree.name, ...path.map((node) => node.name)].filter(isName);
}

export function buildSearchBlocks(lang: Lang): Block[] {
  const blocks: Block[] = [];
  for (const page of source.getPages(lang)) {
    const { structuredData } = page.data;
    const id = page.url;
    blocks.push({
      id,
      page_id: id,
      type: "page",
      content: page.data.title,
      breadcrumbs: breadcrumbsOf(page.url, lang),
      url: page.url,
    });
    let next = 0;
    const nextId = () => `${id}-${next++}`;
    if (page.data.description) {
      blocks.push({
        id: nextId(),
        page_id: id,
        type: "text",
        content: page.data.description,
        url: page.url,
      });
    }
    for (const heading of structuredData.headings) {
      blocks.push({
        id: nextId(),
        page_id: id,
        type: "heading",
        content: heading.content,
        url: `${page.url}#${heading.id}`,
      });
    }
    for (const paragraph of structuredData.contents) {
      blocks.push({
        id: nextId(),
        page_id: id,
        type: "text",
        content: paragraph.content,
        url: paragraph.heading ? `${page.url}#${paragraph.heading}` : page.url,
      });
    }
  }
  blocks.push(...landingCardBlocks(lang));
  return blocks;
}

function landingCardBlocks(lang: Lang): Block[] {
  const mdx = readFileSync(
    join(process.cwd(), "content", "docs", landingFile(lang)),
    "utf8",
  );
  const blocks: Block[] = [];
  for (const card of parseLandingCards(mdx, lang)) {
    const id = `card:${card.href}`;
    const external = isExternal(card.href);
    blocks.push(
      {
        id,
        page_id: id,
        type: "page",
        content: card.title,
        breadcrumbs: external
          ? [docsStrings[lang].externalTrail]
          : [source.getPageTree(lang).name].filter(isName),
        url: card.href,
        ...(external && { external }),
      },
      {
        id: `${id}-0`,
        page_id: id,
        type: "text",
        content: card.text,
        url: card.href,
        ...(external && { external }),
      },
    );
    if (card.keywords) {
      blocks.push({
        id: `${id}-keywords`,
        page_id: id,
        type: "text",
        content: card.keywords,
        url: card.href,
        hidden: true,
        ...(external && { external }),
      });
    }
  }
  return blocks;
}
