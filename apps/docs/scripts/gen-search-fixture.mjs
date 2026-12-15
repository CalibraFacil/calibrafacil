#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const source = join(appDir, "out", "search-index.json");
const target = join(appDir, "lib", "search-rank.fixture.ts");
const TEXT_LIMIT = 180;

let blocks;
try {
  blocks = JSON.parse(readFileSync(source, "utf8"));
} catch {
  console.error(
    `Cannot read ${source}: run \`pnpm --dir apps/docs build\` first.`,
  );
  process.exit(1);
}
if (!Array.isArray(blocks) || blocks.length === 0) {
  console.error(`${source} holds no blocks.`);
  process.exit(1);
}

function cut(text) {
  if (text.length <= TEXT_LIMIT) return text;
  const head = text.slice(0, TEXT_LIMIT);
  const space = head.lastIndexOf(" ");
  return (space > TEXT_LIMIT / 2 ? head.slice(0, space) : head).trimEnd();
}

const pages = [];
const byId = new Map();
for (const block of blocks) {
  if (block.type === "page") {
    const page = {
      url: block.url,
      ...(block.page_id !== block.url && { id: block.page_id }),
      ...(block.external && { external: true }),
      title: block.content,
      breadcrumbs: block.breadcrumbs ?? [],
      description: null,
      keywords: null,
      headings: [],
      texts: [],
    };
    byId.set(block.page_id, page);
    pages.push(page);
    continue;
  }
  const page = byId.get(block.page_id);
  if (!page) throw new Error(`${block.id} comes before its page`);
  if (block.hidden) {
    page.keywords = block.content;
  } else if (block.type === "heading") {
    page.headings.push([block.content, block.url.slice(page.url.length + 1)]);
  } else if (
    block.id === `${page.id ?? page.url}-0` &&
    page.headings.length === 0
  ) {
    page.description = cut(block.content);
  } else {
    const heading = page.headings.findIndex(
      ([, anchor]) => block.url === `${page.url}#${anchor}`,
    );
    page.texts.push(
      heading === -1 ? [cut(block.content)] : [cut(block.content), heading],
    );
  }
}

const rows = (name, items) =>
  `    ${JSON.stringify(name)}: [\n${items.map((item) => `      ${JSON.stringify(item)},`).join("\n")}\n    ],`;

const lines = pages.map((page) => {
  const { headings, texts, ...head } = page;
  return `  {\n    "head": ${JSON.stringify(head)},\n${rows("headings", headings)}\n${rows("texts", texts)}\n  },`;
});

const output = `import type { Block } from "./search-rank.ts";

type FixturePage = {
  head: {
    id?: string;
    external?: true;
    url: string;
    title: string;
    breadcrumbs: string[];
    description: string | null;
    keywords: string | null;
  };
  headings: [string, string][];
  texts: [string, number?][];
};

// prettier-ignore
const pages: FixturePage[] = [
${lines.join("\n")}
];

export const fixtureBlocks: Block[] = pages.flatMap(
  ({ head, headings, texts }) => {
    const { url } = head;
    const id = head.id ?? url;
    const external: { external?: true } = head.external ? { external: true } : {};
    const blocks: Block[] = [
      {
        id,
        page_id: id,
        type: "page",
        content: head.title,
        breadcrumbs: head.breadcrumbs,
        url,
        ...external,
      },
    ];
    const add = (type: "heading" | "text", content: string, at: string) =>
      blocks.push({
        id: \`\${id}-\${blocks.length - 1}\`,
        page_id: id,
        type,
        content,
        url: at,
        ...external,
      });
    if (head.description !== null) add("text", head.description, url);
    for (const [content, anchor] of headings) {
      add("heading", content, \`\${url}#\${anchor}\`);
    }
    for (const [content, heading] of texts) {
      const section = heading === undefined ? undefined : headings[heading];
      add("text", content, section ? \`\${url}#\${section[1]}\` : url);
    }
    if (head.keywords !== null) {
      blocks.push({
        id: \`\${id}-keywords\`,
        page_id: id,
        type: "text",
        content: head.keywords,
        url,
        hidden: true,
        ...external,
      });
    }
    return blocks;
  },
);
`;

mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, output);
const prettier = createRequire(import.meta.url).resolve(
  "prettier/bin/prettier.cjs",
);
execFileSync(process.execPath, [prettier, "--write", target], {
  stdio: "ignore",
});
console.log(
  `Wrote ${target}: ${pages.length} pages, ${blocks.length} blocks, ${(statSync(target).size / 1024).toFixed(0)} KB.`,
);
