#!/usr/bin/env node
// Fails when the docs' copy of the product tokens drifts from the source.
//
// app/global.css mirrors the shared custom properties of
// packages/ui/src/styles/tokens.css (:root and .dark) as a copy, because the
// docs build is standalone and must not pull the UI package. A copy needs a
// guard: per scheme it compares every property both files define, and fails
// on a property that only one of them has, unless it is on an explicit list
// below: a rename or a removal on either side cannot pass as "not shared".
//
// Runs from `check-types`, inside the monorepo only: where packages/ui is not
// on disk (a docs-only checkout) it prints a note and passes.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const sourcePath =
  process.env.CHECK_TOKEN_SYNC_SOURCE ??
  join(appDir, "../../packages/ui/src/styles/tokens.css");
const copyPath =
  process.env.CHECK_TOKEN_SYNC_COPY ?? join(appDir, "app/global.css");

// Below this many shared properties the parser has most likely stopped seeing
// the blocks, and "no differences" would mean nothing.
const MIN_SHARED = 30;

if (!existsSync(sourcePath)) {
  console.log(
    "check-token-sync: packages/ui is not in this checkout, skipping.",
  );
  process.exit(0);
}

// Properties of the UI package the docs deliberately do not copy: the brand
// palette and the ink colour of the product's own screens, the signal aliases
// the instrument-panel components read, the sidebar accent in the dark scheme
// (the docs sidebar is fumadocs'), and the Tailwind theme namespaces, which the
// docs declare in their own @theme block. [scheme or null for both, pattern].
const SOURCE_ONLY = [
  [null, /^--brand(-|$)/],
  [null, /^--ink$/],
  [null, /^--signal-/],
  [".dark", /^--sidebar-primary(-|$)/],
  [null, /^--color-/],
  [null, /^--animate-/],
];

// Properties only the docs define: the code surface and fumadocs' own
// callout colours (app/global.css).
const COPY_ONLY = [/^--code-/, /^--color-fd-/];

const listed = (rules, scheme, name) =>
  rules.some((rule) =>
    Array.isArray(rule)
      ? (rule[0] === null || rule[0] === scheme) && rule[1].test(name)
      : rule.test(name),
  );

const normalize = (value) => value.replace(/\s+/g, " ").trim();

/** Top-level rule blocks as [selector, body], comments removed. */
function topLevelBlocks(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const blocks = [];
  let depth = 0;
  let selectorStart = 0;
  let bodyStart = 0;
  let selector = "";
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === "{") {
      if (depth === 0) {
        selector = text.slice(selectorStart, i);
        bodyStart = i + 1;
      }
      depth++;
    } else if (char === "}") {
      depth--;
      if (depth === 0) {
        blocks.push([normalize(selector), text.slice(bodyStart, i)]);
        selectorStart = i + 1;
      }
    } else if (char === ";" && depth === 0) {
      selectorStart = i + 1;
    }
  }
  return blocks;
}

/** Custom properties declared in a rule body. */
function declarations(body) {
  const found = new Map();
  let depth = 0;
  let start = 0;
  for (let i = 0; i <= body.length; i++) {
    const char = body[i];
    if (char === "(") depth++;
    else if (char === ")") depth--;
    else if ((char === ";" || i === body.length) && depth === 0) {
      const declaration = body.slice(start, i);
      start = i + 1;
      const colon = declaration.indexOf(":");
      if (colon === -1) continue;
      const name = declaration.slice(0, colon).trim();
      if (name.startsWith("--")) {
        found.set(name, normalize(declaration.slice(colon + 1)));
      }
    }
  }
  return found;
}

/** { ":root": Map, ".dark": Map } for a stylesheet. */
function schemes(path) {
  const result = { ":root": new Map(), ".dark": new Map() };
  for (const [selector, body] of topLevelBlocks(readFileSync(path, "utf8"))) {
    for (const part of selector.split(",").map((s) => s.trim())) {
      if (part in result) {
        for (const [name, value] of declarations(body)) {
          result[part].set(name, value);
        }
      }
    }
  }
  return result;
}

const source = schemes(sourcePath);
const copy = schemes(copyPath);

const differences = [];
let shared = 0;
for (const scheme of Object.keys(source)) {
  for (const name of copy[scheme].keys()) {
    if (!source[scheme].has(name) && !listed(COPY_ONLY, scheme, name)) {
      differences.push(
        `${scheme} ${name}\n    global.css has it, tokens.css does not (renamed or removed there? docs-only properties go in COPY_ONLY)`,
      );
    }
  }
  for (const [name, value] of source[scheme]) {
    if (!copy[scheme].has(name)) {
      if (!listed(SOURCE_ONLY, scheme, name)) {
        differences.push(
          `${scheme} ${name}\n    tokens.css has it, global.css does not (copy it, or add it to SOURCE_ONLY)`,
        );
      }
      continue;
    }
    shared++;
    const copied = copy[scheme].get(name);
    if (copied !== value) {
      differences.push(
        `${scheme} ${name}\n    tokens.css: ${value}\n    global.css: ${copied}`,
      );
    }
  }
}

if (shared < MIN_SHARED) {
  console.error(
    `check-token-sync: only ${shared} shared properties found (expected at least ${MIN_SHARED}); the parser or the files changed shape.`,
  );
  process.exit(1);
}

if (differences.length > 0) {
  console.error(
    `check-token-sync: apps/docs/app/global.css differs from packages/ui/src/styles/tokens.css:\n\n  ${differences.join("\n\n  ")}\n\nUpdate the copy in global.css (or tokens.css) so they match.`,
  );
  process.exit(1);
}

console.log(`check-token-sync: ${shared} shared properties match tokens.css.`);
