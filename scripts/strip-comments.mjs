#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { parseSync } from "oxc-parser";
import { isScalar, parseAllDocuments, Parser, visit } from "yaml";
import { fileURLToPath } from "node:url";
import {
  hashDirective,
  isAllowedScriptComment,
  isCommentExemptPath,
  isDockerParserDirective,
  markupDirective,
  renderScriptDirective,
  scriptCommentDirectives,
  sqlDirective,
  styleDirective,
} from "../packages/oxlint-plugin-calibra/src/lib/comment-directives.ts";

const HELP = `Usage: node scripts/strip-comments.mjs [options] [path ...]

Removes every comment from the tracked text files of the repository and keeps
only the machine-read directives the toolchain needs (the allowlist shared with
the calibra/no-comments lint rule, packages/oxlint-plugin-calibra/src/lib/comment-directives.ts).

Comments are found by real parsers and lexers, never by a regular expression over
the text: oxc-parser for TS/TSX/JS/MJS/CJS, the yaml package's lexer for YAML,
and exact lexers for JSONC, CSS, SQL (strings, quoted identifiers, nested block
comments, dollar quoting), shell, Dockerfile, Caddyfile, HTML/SVG, Markdown, MDX
and the line-comment formats (.env, ignore files, CODEOWNERS, _headers, ...).
Every TS/JS file is parsed again after the change and its AST compared with the
original one; every YAML and JSON file is parsed again and its value compared.
A file the parser rejects is left alone and reported.

A changed file that Prettier formatted cleanly before is formatted again.
Running the script twice changes nothing the second time.

Not touched: packages/math-engine and validation (the engine's sources and its
validation dossiers are byte-pinned), the generated .env.example files (they
document each variable), lockfiles, LICENSE, CHANGELOG.md
(release-please), generated files (*.gen.ts, *.generated.*, .po catalogs),
the vendored ICP-Brasil trust store, binary files, and the content of fenced code
blocks and inline code in Markdown and MDX.

With no path, every tracked file is processed; a path limits the run to the
tracked files under it.

Options:
  --check      change nothing; exit 1 when a comment would be removed
  --stats      print the number of comments removed per language and per package
  --json       print the statistics as JSON
  --list       print each changed file
  -h, --help   show this help

Before rebasing a branch onto the sweep:
  node scripts/strip-comments.mjs && pnpm format
`;

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

const args = import.meta.main ? process.argv.slice(2) : [];
if (args.includes("-h") || args.includes("--help")) {
  process.stdout.write(HELP);
  process.exit(0);
}
const checkOnly = args.includes("--check");
const printStats = args.includes("--stats");
const printJson = args.includes("--json");
const listFiles = args.includes("--list");
const unknown = args.filter(
  (arg) =>
    arg.startsWith("-") &&
    !["--check", "--stats", "--json", "--list"].includes(arg),
);
if (unknown.length > 0) {
  process.stderr.write(`Unknown option ${unknown.join(", ")}\n\n${HELP}`);
  process.exit(2);
}
const scopes = args.filter((arg) => !arg.startsWith("-"));

const EXCLUDED_PREFIXES = ["validation/", "packages/signing/trust-store/"];
const EXCLUDED_SEGMENTS = new Set([
  "node_modules",
  "dist",
  "out",
  "build",
  ".next",
  "coverage",
  ".source",
  ".repos",
]);
const EXCLUDED_NAMES = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "CHANGELOG.md",
  ".bun-version",
  ".nvmrc",
]);
const EXCLUDED_PATTERNS = [
  /^LICENSE/i,
  /\.gen\.[cm]?[jt]sx?$/,
  /\.generated\.[^/]+$/,
  /\.po$/,
];

export function excluded(file) {
  if (isCommentExemptPath(file)) return true;
  if (EXCLUDED_PREFIXES.some((prefix) => file.startsWith(prefix))) return true;
  const parts = file.split("/");
  if (parts.some((part) => EXCLUDED_SEGMENTS.has(part))) return true;
  const name = parts.at(-1) ?? "";
  if (EXCLUDED_NAMES.has(name)) return true;
  return EXCLUDED_PATTERNS.some((pattern) => pattern.test(name));
}

function languageOf(file) {
  const name = path.basename(file);
  const ext = path.extname(name).toLowerCase();
  if (
    [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)
  )
    return "script";
  if ([".json", ".jsonc", ".json5"].includes(ext)) return "jsonc";
  if (ext === ".css") return "css";
  if (ext === ".sql") return "sql";
  if (ext === ".yml" || ext === ".yaml") return "yaml";
  if (ext === ".sh" || ext === ".bash") return "shell";
  if (name === "Dockerfile" || name.startsWith("Dockerfile."))
    return "dockerfile";
  if (name === "Caddyfile") return "caddyfile";
  if (ext === ".html" || ext === ".htm" || ext === ".svg" || ext === ".xml")
    return "markup";
  if (ext === ".md") return "markdown";
  if (ext === ".mdx") return "mdx";
  if (ext === ".toml") return "toml";
  if (ext === ".py") return "python";
  if (name === "robots.txt") return "robots";
  if (name === ".npmrc" || name === ".editorconfig") return "ini";
  if (
    name === ".env.example" ||
    name.startsWith(".env.") ||
    [
      ".gitignore",
      ".dockerignore",
      ".prettierignore",
      ".gitattributes",
      "CODEOWNERS",
      "_headers",
      "_redirects",
      ".oxlintignore",
    ].includes(name)
  ) {
    return "hashline";
  }
  return null;
}

function packageOf(file) {
  const parts = file.split("/");
  if ((parts[0] === "apps" || parts[0] === "packages") && parts.length > 2)
    return `${parts[0]}/${parts[1]}`;
  if (parts.length === 1) return "(root)";
  return parts[0];
}

const WS = new Set([" ", "\t"]);
const OPENERS = new Set(["{", "(", "["]);
const CLOSERS = new Set(["}", ")", "]"]);

function lineStart(text, index) {
  return text.lastIndexOf("\n", index - 1) + 1;
}

function lineEnd(text, index) {
  const end = text.indexOf("\n", index);
  return end === -1 ? text.length : end;
}

function isBlank(line) {
  return line.trim() === "";
}

function collapseAround(text, at) {
  const nextEnd = lineEnd(text, at);
  const next = text.slice(at, nextEnd);
  const prevStart = at === 0 ? 0 : lineStart(text, at - 1);
  const prev = at === 0 ? null : text.slice(prevStart, at - 1);
  if (at >= text.length) {
    let cut = text.length;
    while (cut > 0 && text[cut - 1] === "\n") {
      const start = lineStart(text, cut - 1);
      if (start === cut - 1 && start > 0 && text[start - 1] === "\n")
        cut = start;
      else break;
    }
    return text.slice(0, cut);
  }
  if (isBlank(next) && nextEnd < text.length) {
    const prevTrimmed = prev === null ? "" : prev.trimEnd();
    if (
      prev === null ||
      isBlank(prev) ||
      OPENERS.has(prevTrimmed.at(-1) ?? "")
    ) {
      return text.slice(0, at) + text.slice(nextEnd + 1);
    }
  }
  if (
    prev !== null &&
    isBlank(prev) &&
    CLOSERS.has(next.trimStart()[0] ?? "")
  ) {
    return text.slice(0, prevStart) + text.slice(at);
  }
  return text;
}

function removeRange(text, start, end, { collapse = true } = {}) {
  const ls = lineStart(text, start);
  const le = lineEnd(text, end);
  const before = text.slice(ls, start);
  const after = text.slice(end, le);
  if (isBlank(before) && isBlank(after)) {
    if (le < text.length) {
      const next = text.slice(0, ls) + text.slice(le + 1);
      return collapse ? collapseAround(next, ls) : next;
    }
    const cutFrom = ls > 0 ? ls - 1 : 0;
    const next = text.slice(0, cutFrom) + (ls > 0 ? "\n" : "");
    return collapse ? collapseAround(next, next.length) : next;
  }
  if (isBlank(before)) {
    let stop = end;
    while (WS.has(text[stop])) stop++;
    return text.slice(0, start) + text.slice(stop);
  }
  if (isBlank(after)) {
    let from = start;
    while (from > ls && WS.has(text[from - 1])) from--;
    return text.slice(0, from) + text.slice(le);
  }
  let from = start;
  let stop = end;
  while (from > ls && WS.has(text[from - 1])) from--;
  while (stop < le && WS.has(text[stop])) stop++;
  const hadSpace = from < start || stop > end;
  const left = text[from - 1] ?? "";
  const right = text[stop] ?? "";
  let replacement = "";
  if (text.slice(start, end).includes("\n")) replacement = "\n";
  else if (/[\w$]/.test(left) && /[\w$]/.test(right)) replacement = " ";
  else if (
    hadSpace &&
    !OPENERS.has(left) &&
    !CLOSERS.has(right) &&
    right !== "," &&
    right !== ";"
  )
    replacement = " ";
  return text.slice(0, from) + replacement + text.slice(stop);
}

function applyEdits(text, edits, options) {
  const sorted = edits.toSorted((a, b) => b.start - a.start || b.end - a.end);
  let result = text;
  let floor = Infinity;
  for (const edit of sorted) {
    if (edit.end > floor) continue;
    if (edit.replacement === null)
      result = removeRange(result, edit.start, edit.end, options);
    else
      result =
        result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
    floor = edit.start;
  }
  return result;
}

function walk(node, visit) {
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit);
    return;
  }
  if (!node || typeof node !== "object") return;
  if (typeof node.type === "string") visit(node);
  for (const key of Object.keys(node)) {
    if (key === "parent") continue;
    const value = node[key];
    if (value && typeof value === "object") walk(value, visit);
  }
}

const POSITION_KEYS = new Set([
  "start",
  "end",
  "range",
  "loc",
  "comments",
  "raw",
  "parent",
]);

function cleanJsxText(value) {
  const lines = value.split(/\r\n|\n|\r/);
  let lastNonEmpty = 0;
  for (let i = 0; i < lines.length; i++)
    if (/[^ \t]/.test(lines[i])) lastNonEmpty = i;
  let out = "";
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i].replace(/\t/g, " ");
    if (i !== 0) line = line.replace(/^[ ]+/, "");
    if (i !== lines.length - 1) line = line.replace(/[ ]+$/, "");
    if (line) {
      if (i !== lastNonEmpty) line += " ";
      out += line;
    }
  }
  return out;
}

function fingerprint(node) {
  if (Array.isArray(node)) {
    const items = [];
    for (const item of node) {
      if (
        item &&
        typeof item === "object" &&
        item.type === "JSXExpressionContainer" &&
        item.expression?.type === "JSXEmptyExpression"
      )
        continue;
      const value = fingerprint(item);
      if (item && typeof item === "object" && item.type === "JSXText") {
        if (value.text === "") continue;
        const last = items.at(-1);
        if (last && last.type === "JSXText") {
          last.text += value.text;
          continue;
        }
      }
      items.push(value);
    }
    return items;
  }
  if (!node || typeof node !== "object") return node;
  if (node.type === "JSXText")
    return { type: "JSXText", text: cleanJsxText(node.value) };
  const out = {};
  for (const key of Object.keys(node)) {
    if (POSITION_KEYS.has(key)) continue;
    out[key] = fingerprint(node[key]);
  }
  return out;
}

function scriptEdits(file, text) {
  const result = parseSync(file, text);
  if (result.errors.length > 0) return { error: result.errors[0].message };
  const edits = [];
  const removed = [];
  for (const comment of result.comments) {
    const kind = comment.type;
    const raw = text.slice(comment.start, comment.end);
    if (comment.start === 0 && raw.startsWith("#!")) continue;
    const value = kind === "Line" ? raw.slice(2) : raw.slice(2, -2);
    if (isAllowedScriptComment(kind, value)) continue;
    const directives = scriptCommentDirectives(kind, value);
    if (directives.length === 0) {
      edits.push({ start: comment.start, end: comment.end, replacement: null });
      removed.push(comment);
      continue;
    }
    const opener = raw.startsWith("/**") ? "/**" : "/*";
    const indent = text.slice(lineStart(text, comment.start), comment.start);
    const pad = isBlank(indent) ? indent : " ";
    edits.push({
      start: comment.start,
      end: comment.end,
      replacement: directives
        .map((directive) => renderScriptDirective(kind, directive, opener))
        .join(kind === "Line" ? "" : `\n${pad}`),
      directive: true,
    });
  }
  if (removed.length > 0) {
    walk(result.program, (node) => {
      if (
        node.type !== "JSXExpressionContainer" ||
        node.expression?.type !== "JSXEmptyExpression"
      )
        return;
      const inside = edits.filter(
        (edit) => edit.start >= node.start && edit.end <= node.end,
      );
      if (
        inside.length === 0 ||
        inside.some((edit) => edit.replacement !== null)
      )
        return;
      for (const edit of inside) edits.splice(edits.indexOf(edit), 1);
      edits.push({
        start: node.start,
        end: node.end,
        replacement: null,
        count: inside.length,
      });
    });
  }
  return { edits, removedCount: removed.length, program: result.program };
}

function verifyScript(file, before, after) {
  const next = parseSync(file, after);
  if (next.errors.length > 0)
    return `the result does not parse: ${next.errors[0].message}`;
  const original = parseSync(file, before);
  if (
    !isDeepStrictEqual(fingerprint(original.program), fingerprint(next.program))
  )
    return "the AST changed";
  return null;
}

function jsoncComments(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      i++;
      while (i < text.length && text[i] !== '"') i += text[i] === "\\" ? 2 : 1;
      i++;
    } else if (ch === "/" && text[i + 1] === "/") {
      const end = lineEnd(text, i);
      found.push({ start: i, end });
      i = end;
    } else if (ch === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      const end = close === -1 ? text.length : close + 2;
      found.push({ start: i, end });
      i = end;
    } else i++;
  }
  return found;
}

function blankRanges(text, ranges) {
  let out = text;
  for (const { start, end } of ranges.toSorted((a, b) => b.start - a.start)) {
    out =
      out.slice(0, start) +
      text.slice(start, end).replace(/[^\n]/g, " ") +
      out.slice(end);
  }
  return out;
}

function parseLooseJson(text) {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
    } else if (ch === ",") {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] !== "}" && text[j] !== "]") out += ch;
      i++;
    } else {
      out += ch;
      i++;
    }
  }
  return JSON.parse(out);
}

function cssComments(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      i++;
      while (i < text.length && text[i] !== ch && text[i] !== "\n")
        i += text[i] === "\\" ? 2 : 1;
      i++;
    } else if (ch === "/" && text[i + 1] === "*") {
      const close = text.indexOf("*/", i + 2);
      const end = close === -1 ? text.length : close + 2;
      found.push({ start: i, end, body: text.slice(i + 2, end - 2) });
      i = end;
    } else if (
      /url\(/iy.test(text.slice(i, i + 4)) &&
      !/[\w-]/.test(text[i - 1] ?? "")
    ) {
      let j = i + 4;
      while (WS.has(text[j]) || text[j] === "\n") j++;
      if (text[j] === '"' || text[j] === "'") i = j;
      else {
        const close = text.indexOf(")", j);
        i = close === -1 ? text.length : close + 1;
      }
    } else i++;
  }
  return found;
}

function sqlComments(text) {
  const found = [];
  const scan = (from, to, inBody) => {
    let i = from;
    while (i < to) {
      const ch = text[i];
      if (ch === "'") {
        const escaped =
          /[eE]/.test(text[i - 1] ?? "") && !/[\w$]/.test(text[i - 2] ?? "");
        i++;
        while (i < to) {
          if (escaped && text[i] === "\\") i += 2;
          else if (text[i] === "'" && text[i + 1] === "'") i += 2;
          else if (text[i] === "'") break;
          else i++;
        }
        i++;
      } else if (ch === '"') {
        i++;
        while (i < to) {
          if (text[i] === '"' && text[i + 1] === '"') i += 2;
          else if (text[i] === '"') break;
          else i++;
        }
        i++;
      } else if (ch === "-" && text[i + 1] === "-") {
        const end = Math.min(lineEnd(text, i), to);
        found.push({ start: i, end, body: text.slice(i + 2, end), inBody });
        i = end;
      } else if (ch === "/" && text[i + 1] === "*") {
        let depth = 1;
        let j = i + 2;
        while (j < to && depth > 0) {
          if (text[j] === "/" && text[j + 1] === "*") {
            depth++;
            j += 2;
          } else if (text[j] === "*" && text[j + 1] === "/") {
            depth--;
            j += 2;
          } else j++;
        }
        found.push({
          start: i,
          end: j,
          body: text.slice(i + 2, j - 2),
          inBody,
        });
        i = j;
      } else if (ch === "$" && !/[\w$]/.test(text[i - 1] ?? "")) {
        const tag = /^\$([A-Za-z_][A-Za-z0-9_]*)?\$/.exec(
          text.slice(i, i + 64),
        );
        if (!tag) {
          i++;
          continue;
        }
        const close = text.indexOf(tag[0], i + tag[0].length);
        const bodyStart = i + tag[0].length;
        const bodyEnd = close === -1 ? to : close;
        const lead = text
          .slice(Math.max(from, i - 40), i)
          .replace(/\s+/g, " ")
          .trimEnd()
          .toUpperCase();
        if (/(?:\bAS|\bDO)$/.test(lead)) scan(bodyStart, bodyEnd, true);
        i = close === -1 ? to : close + tag[0].length;
      } else i++;
    }
  };
  scan(0, text.length, false);
  return found;
}

function shellComments(
  text,
  { firstLineShebang = true, embedded = false } = {},
) {
  const found = [];
  let i = 0;
  const heredocs = [];
  let quote = null;
  let lineNo = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") {
      lineNo++;
      i++;
      if (heredocs.length > 0 && quote === null) {
        while (heredocs.length > 0) {
          const { tag, strip } = heredocs.shift();
          for (;;) {
            const end = lineEnd(text, i);
            const line = text.slice(i, end);
            i = end + 1;
            if (
              (strip || embedded ? line.trim() : line) === tag ||
              i > text.length
            )
              break;
          }
        }
      }
      continue;
    }
    if (quote === "'") {
      if (ch === "'") quote = null;
      i++;
      continue;
    }
    if (quote === "$'") {
      if (ch === "\\") i += 2;
      else {
        if (ch === "'") quote = null;
        i++;
      }
      continue;
    }
    if (quote === '"' || quote === "`") {
      if (ch === "\\") i += 2;
      else {
        if (ch === quote) quote = null;
        i++;
      }
      continue;
    }
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === "`") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "$" && text[i + 1] === "'") {
      quote = "$'";
      i += 2;
      continue;
    }
    if (ch === "<" && text[i + 1] === "<" && text[i + 2] !== "<") {
      const match = /^<<(-?)\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\2/.exec(
        text.slice(i, i + 80),
      );
      if (match) {
        heredocs.push({ tag: match[3], strip: match[1] === "-" });
        i += match[0].length;
        continue;
      }
    }
    if (ch === "#") {
      const prev = text[i - 1];
      const atWordStart =
        i === 0 ||
        prev === "\n" ||
        WS.has(prev) ||
        prev === ";" ||
        prev === "&" ||
        prev === "|" ||
        prev === "(" ||
        prev === ")";
      if (atWordStart) {
        const end = lineEnd(text, i);
        const body = text.slice(i + 1, end);
        const shebang = firstLineShebang && i === 0 && text[1] === "!";
        if (!shebang) found.push({ start: i, end, body });
        i = end;
        continue;
      }
    }
    i++;
  }
  return found;
}

function lineCommentStarts(text, { markers = ["#"], column0 = false } = {}) {
  const found = [];
  let offset = 0;
  for (const line of text.split("\n")) {
    const trimmed = line.trimStart();
    const lead = line.length - trimmed.length;
    if (
      (!column0 || lead === 0) &&
      markers.some((marker) => trimmed.startsWith(marker))
    ) {
      found.push({
        start: offset + lead,
        end: offset + line.length,
        body: trimmed.slice(1),
      });
    }
    offset += line.length + 1;
  }
  return found;
}

function dockerfileComments(text) {
  const found = [];
  let offset = 0;
  let inDirectives = true;
  const lines = text.split("\n");
  let heredoc = null;
  for (const line of lines) {
    const trimmed = line.trimStart();
    if (heredoc) {
      if (trimmed === heredoc) heredoc = null;
    } else if (trimmed.startsWith("#")) {
      const body = trimmed.slice(1);
      const keep = inDirectives && isDockerParserDirective(body);
      if (!keep) {
        inDirectives = false;
        found.push({
          start: offset + line.length - trimmed.length,
          end: offset + line.length,
          body,
        });
      }
    } else {
      if (trimmed !== "" || inDirectives) inDirectives = false;
      const doc = /<<-?\s*["']?([A-Za-z_][A-Za-z0-9_]*)["']?/.exec(trimmed);
      if (doc && /^(RUN|COPY|ADD)\b/i.test(trimmed)) heredoc = doc[1];
    }
    offset += line.length + 1;
  }
  return found;
}

function caddyComments(text) {
  const found = [];
  let i = 0;
  let quote = null;
  while (i < text.length) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\" && quote === '"') i += 2;
      else {
        if (ch === quote) quote = null;
        i++;
      }
      continue;
    }
    if (ch === '"' || ch === "`") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "#" && (i === 0 || /\s/.test(text[i - 1]))) {
      const end = lineEnd(text, i);
      found.push({ start: i, end, body: text.slice(i + 1, end) });
      i = end;
      continue;
    }
    i++;
  }
  return found;
}

function tomlComments(text) {
  const found = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
      const delim = text.slice(i, i + 3);
      const close = text.indexOf(delim, i + 3);
      i = close === -1 ? text.length : close + 3;
    } else if (text[i] === '"') {
      i++;
      while (i < text.length && text[i] !== '"' && text[i] !== "\n")
        i += text[i] === "\\" ? 2 : 1;
      i++;
    } else if (text[i] === "'") {
      const close = text.indexOf("'", i + 1);
      i = close === -1 ? text.length : close + 1;
    } else if (text[i] === "#") {
      const end = lineEnd(text, i);
      found.push({ start: i, end, body: text.slice(i + 1, end) });
      i = end;
    } else i++;
  }
  return found;
}

function markupComments(text, file) {
  const found = [];
  const nested = [];
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("<!--", i)) {
      const close = text.indexOf("-->", i + 4);
      const end = close === -1 ? text.length : close + 3;
      found.push({ start: i, end, body: text.slice(i + 4, end - 3) });
      i = end;
    } else if (text.startsWith("<![CDATA[", i)) {
      const close = text.indexOf("]]>", i);
      i = close === -1 ? text.length : close + 3;
    } else {
      const raw = /^<(script|style)\b([^>]*)>/i.exec(text.slice(i, i + 400));
      if (raw) {
        const tag = raw[1].toLowerCase();
        const bodyStart = i + raw[0].length;
        const close = text.toLowerCase().indexOf(`</${tag}`, bodyStart);
        const bodyEnd = close === -1 ? text.length : close;
        const type = /\btype\s*=\s*["']?([^"'\s>]+)/i
          .exec(raw[2])?.[1]
          ?.toLowerCase();
        const isScript =
          tag === "script" &&
          (!type || type === "module" || type.includes("javascript"));
        if (tag === "style" || isScript)
          nested.push({ tag, start: bodyStart, end: bodyEnd, file });
        i = bodyEnd;
      } else i++;
    }
  }
  return { found, nested };
}

function fencedRegions(text) {
  const regions = [];
  const lines = text.split("\n");
  let offset = 0;
  let open = null;
  for (const line of lines) {
    const fence = /^(\s*)(`{3,}|~{3,})/.exec(line);
    if (open) {
      if (
        fence &&
        fence[2][0] === open.char &&
        fence[2].length >= open.length &&
        line.trim() === fence[2]
      ) {
        regions.push({ start: open.start, end: offset + line.length });
        open = null;
      }
    } else if (fence) {
      open = { start: offset, char: fence[2][0], length: fence[2].length };
    }
    offset += line.length + 1;
  }
  if (open) regions.push({ start: open.start, end: text.length });
  return regions;
}

function markdownComments(text, { mdx }) {
  const found = [];
  const fences = fencedRegions(text);
  let fence = 0;
  let i = 0;
  while (i < text.length) {
    while (fence < fences.length && fences[fence].end <= i) fence++;
    if (fence < fences.length && fences[fence].start <= i) {
      i = fences[fence].end;
      continue;
    }
    const ch = text[i];
    if (ch === "`") {
      let run = 1;
      while (text[i + run] === "`") run++;
      const ticks = "`".repeat(run);
      let close = text.indexOf(ticks, i + run);
      while (close !== -1 && text[close + run] === "`")
        close = text.indexOf(ticks, close + run + 1);
      i = close === -1 ? i + run : close + run;
      continue;
    }
    if (!mdx && text.startsWith("<!--", i)) {
      const close = text.indexOf("-->", i + 4);
      const end = close === -1 ? text.length : close + 3;
      found.push({ start: i, end, body: text.slice(i + 4, end - 3) });
      i = end;
      continue;
    }
    if (mdx && ch === "{") {
      const match = /^\{\s*\/\*([\s\S]*?)\*\/\s*\}/.exec(
        text.slice(i, i + 20000),
      );
      if (match) {
        found.push({ start: i, end: i + match[0].length, body: match[1] });
        i += match[0].length;
        continue;
      }
    }
    i++;
  }
  return found;
}

function yamlComments(text) {
  const found = [];
  const seen = new Set();
  const visit = (node) => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item);
      return;
    }
    if (!node || typeof node !== "object" || seen.has(node)) return;
    seen.add(node);
    if (
      node.type === "comment" &&
      typeof node.offset === "number" &&
      typeof node.source === "string"
    ) {
      found.push({
        start: node.offset,
        end: node.offset + node.source.length,
        body: node.source.slice(1),
      });
      return;
    }
    for (const value of Object.values(node))
      if (value && typeof value === "object") visit(value);
  };
  for (const token of new Parser().parse(text)) visit(token);
  for (const comment of found) {
    if (text.slice(comment.start, comment.end) !== `#${comment.body}`)
      throw new Error("YAML comment offsets do not match the source");
  }
  return found.toSorted((a, b) => a.start - b.start);
}

function runBlockShellComments(text) {
  const found = [];
  for (const doc of parseAllDocuments(text)) {
    visit(doc, {
      Pair(_, pair) {
        if (
          !isScalar(pair.key) ||
          pair.key.value !== "run" ||
          !isScalar(pair.value)
        )
          return;
        if (pair.value.type !== "BLOCK_LITERAL" || !pair.value.range) return;
        const [start, end] = pair.value.range;
        const bodyStart = text.indexOf("\n", start) + 1;
        if (bodyStart === 0 || bodyStart >= end) return;
        for (const comment of shellComments(text.slice(bodyStart, end), {
          firstLineShebang: false,
          embedded: true,
        })) {
          found.push({
            start: bodyStart + comment.start,
            end: bodyStart + comment.end,
            body: comment.body,
            run: true,
          });
        }
      },
    });
  }
  return found;
}

function runScripts(value, out = []) {
  if (Array.isArray(value)) for (const item of value) runScripts(item, out);
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key === "run" && typeof item === "string") out.push(item);
      else runScripts(item, out);
    }
  }
  return out;
}

function withoutRunScripts(value) {
  return JSON.parse(
    JSON.stringify(value, (key, item) =>
      key === "run" && typeof item === "string" ? "" : item,
    ),
  );
}

function yamlValue(text) {
  return parseAllDocuments(text).map((doc) => {
    if (doc.errors.length > 0) throw new Error(doc.errors[0].message);
    return doc.toJS();
  });
}

function simpleEdits(comments, directiveOf) {
  const edits = [];
  let removed = 0;
  for (const comment of comments) {
    const body = comment.body ?? "";
    const directive = directiveOf(body);
    if (directive === null) {
      edits.push({ start: comment.start, end: comment.end, replacement: null });
      removed++;
    } else if (directive !== body && directive !== body.trim()) {
      edits.push({
        start: comment.end - body.length,
        end: comment.end,
        replacement: ` ${directive}`,
      });
    }
  }
  return { edits, removedCount: removed };
}

const never = () => null;

export function stripFile(file, text) {
  const language = languageOf(file);
  switch (language) {
    case "script": {
      const result = scriptEdits(file, text);
      if (result.error) return { error: result.error };
      const after = applyEdits(text, result.edits);
      if (after === text) return { text, removed: 0 };
      const problem = verifyScript(file, text, after);
      if (problem) return { error: problem };
      return { text: after, removed: result.removedCount };
    }
    case "jsonc": {
      const comments = jsoncComments(text);
      if (comments.length === 0) return { text, removed: 0 };
      const after = applyEdits(
        text,
        comments.map(({ start, end }) => ({ start, end, replacement: null })),
      );
      try {
        if (
          !isDeepStrictEqual(
            parseLooseJson(blankRanges(text, comments)),
            parseLooseJson(after),
          )
        )
          return { error: "the JSON value changed" };
      } catch (error) {
        return { error: `the JSON does not parse: ${error.message}` };
      }
      return { text: after, removed: comments.length };
    }
    case "css": {
      const { edits, removedCount } = simpleEdits(
        cssComments(text),
        styleDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "sql": {
      const { edits, removedCount } = simpleEdits(
        sqlComments(text),
        sqlDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "yaml": {
      const comments = yamlComments(text);
      if (file.startsWith(".github/"))
        comments.push(...runBlockShellComments(text));
      const { edits, removedCount } = simpleEdits(comments, hashDirective);
      if (edits.length === 0) return { text, removed: 0 };
      const after = applyEdits(text, edits);
      try {
        const before = yamlValue(text);
        const next = yamlValue(after);
        if (
          !isDeepStrictEqual(withoutRunScripts(before), withoutRunScripts(next))
        )
          return { error: "the YAML value changed" };
        const scripts = runScripts(before);
        const nextScripts = runScripts(next);
        for (let index = 0; index < scripts.length; index++) {
          if (scripts[index] === nextScripts[index]) continue;
          const problem = verifyShell(scripts[index], nextScripts[index]);
          if (problem) return { error: `a run script: ${problem}` };
        }
      } catch (error) {
        return { error: `the YAML does not parse: ${error.message}` };
      }
      return { text: after, removed: removedCount };
    }
    case "shell": {
      const { edits, removedCount } = simpleEdits(
        shellComments(text),
        hashDirective,
      );
      if (removedCount === 0) return { text, removed: 0 };
      const after = applyEdits(text, edits);
      const problem = verifyShell(text, after);
      if (problem) return { error: problem };
      return { text: after, removed: removedCount };
    }
    case "dockerfile": {
      const { edits, removedCount } = simpleEdits(
        dockerfileComments(text),
        never,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "caddyfile": {
      const { edits, removedCount } = simpleEdits(
        caddyComments(text),
        hashDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "toml": {
      const { edits, removedCount } = simpleEdits(
        tomlComments(text),
        hashDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "robots": {
      const { edits, removedCount } = simpleEdits(
        tomlComments(text),
        hashDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "ini": {
      const { edits, removedCount } = simpleEdits(
        lineCommentStarts(text, { markers: ["#", ";"] }),
        never,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "hashline": {
      const column0 = !path.basename(file).startsWith(".env");
      const { edits, removedCount } = simpleEdits(
        lineCommentStarts(text, { column0 }),
        hashDirective,
      );
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    case "python": {
      return { text, removed: 0 };
    }
    case "markup": {
      const { found, nested } = markupComments(text, file);
      const { edits, removedCount } = simpleEdits(found, markupDirective);
      let removed = removedCount;
      for (const region of nested) {
        const body = text.slice(region.start, region.end);
        const inner = stripFile(
          region.tag === "style" ? `${file}.css` : `${file}.js`,
          body,
        );
        if (inner.error)
          return { error: `inline <${region.tag}>: ${inner.error}` };
        if (inner.removed > 0) {
          edits.push({
            start: region.start,
            end: region.end,
            replacement: inner.text,
          });
          removed += inner.removed;
        }
      }
      return { text: applyEdits(text, edits), removed };
    }
    case "markdown":
    case "mdx": {
      const found = markdownComments(text, { mdx: language === "mdx" });
      const { edits, removedCount } = simpleEdits(found, markupDirective);
      return { text: applyEdits(text, edits), removed: removedCount };
    }
    default:
      return { text, removed: 0 };
  }
}

function bashSyntax(source) {
  return spawnSync("bash", ["-n"], { input: source, encoding: "utf8" });
}

function verifyShell(before, after) {
  const check = bashSyntax;
  const original = check(before);
  if (original.error || original.status !== 0) return null;
  const next = check(after);
  return next.status === 0
    ? null
    : `bash -n rejects the result: ${next.stderr.trim()}`;
}

function trackedFiles() {
  const out = execFileSync(
    "git",
    ["ls-files", "-z", "--", ...(scopes.length > 0 ? scopes : ["."])],
    {
      cwd: repoRoot,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return out.split("\0").filter(Boolean);
}

let prettierModule;
async function prettier() {
  if (!prettierModule) prettierModule = await import("prettier");
  return prettierModule;
}

const PRETTIER_LANGUAGES = new Set([
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".css",
  ".md",
]);

async function formatIfClean(file, before, after) {
  if (!PRETTIER_LANGUAGES.has(path.extname(file))) return after;
  const api = await prettier();
  const absolute = path.join(repoRoot, file);
  const info = await api.getFileInfo(absolute, {
    ignorePath: path.join(repoRoot, ".prettierignore"),
  });
  if (info.ignored || !info.inferredParser) return after;
  const options = {
    ...(await api.resolveConfig(absolute)),
    filepath: absolute,
  };
  if (!(await api.check(before, options))) return after;
  return api.format(after, options);
}

async function main() {
  const stats = { files: 0, comments: 0, byLanguage: {}, byPackage: {} };
  const failures = [];
  const changed = [];
  for (const file of trackedFiles()) {
    if (excluded(file) || languageOf(file) === null) continue;
    const absolute = path.join(repoRoot, file);
    let buffer;
    try {
      buffer = readFileSync(absolute);
    } catch {
      continue;
    }
    if (buffer.includes(0)) continue;
    const before = buffer.toString("utf8");
    let result;
    try {
      result = stripFile(file, before);
    } catch (error) {
      failures.push({ file, reason: error.message });
      continue;
    }
    if (result.error) {
      failures.push({ file, reason: result.error });
      continue;
    }
    if (result.text === before) continue;
    const formatted = checkOnly
      ? result.text
      : await formatIfClean(file, before, result.text);
    if (formatted === before) continue;
    const language = languageOf(file);
    stats.files++;
    stats.comments += result.removed;
    stats.byLanguage[language] =
      (stats.byLanguage[language] ?? 0) + result.removed;
    const pkg = packageOf(file);
    stats.byPackage[pkg] = (stats.byPackage[pkg] ?? 0) + result.removed;
    changed.push({ file, removed: result.removed });
    if (!checkOnly) writeFileSync(absolute, formatted);
  }
  if (listFiles)
    for (const { file, removed } of changed)
      process.stdout.write(`${file}\t${removed}\n`);
  if (printJson)
    process.stdout.write(
      `${JSON.stringify({ ...stats, failures }, null, 2)}\n`,
    );
  else if (printStats) {
    const table = (record) =>
      Object.entries(record ?? {})
        .toSorted((a, b) => b[1] - a[1])
        .map(([key, count]) => `  ${String(count).padStart(6)}  ${key}`)
        .join("\n");
    process.stdout.write(
      `${stats.comments} comments in ${stats.files} files\n\nBy language:\n${table(stats.byLanguage)}\n\nBy package:\n${table(stats.byPackage)}\n`,
    );
  }
  for (const { file, reason } of failures)
    process.stderr.write(`skipped ${file}: ${reason}\n`);
  if (checkOnly && changed.length > 0) {
    process.stderr.write(
      `${changed.length} files have comments; run node scripts/strip-comments.mjs\n`,
    );
    process.exit(1);
  }
  if (failures.length > 0) process.exit(1);
  if (!checkOnly && !printStats && !printJson)
    process.stdout.write(
      `Removed ${stats.comments} comments from ${stats.files} files.\n`,
    );
}

if (import.meta.main) await main();
