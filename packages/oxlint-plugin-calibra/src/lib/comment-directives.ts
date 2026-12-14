export type ScriptCommentKind = "Line" | "Block";

const COMMENT_EXEMPT_PATHS: readonly RegExp[] = [
  /(^|\/)packages\/math-engine\//,
  /(^|\/)validation\/math-engine\//,
  /(^|\/)\.env\.example$/,
  /\.gen\.[cm]?[jt]sx?$/,
  /\.generated\.[^/]+$/,
  /(^|\/)__golden__\//,
];

export function isCommentExemptPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return COMMENT_EXEMPT_PATHS.some((pattern) => pattern.test(normalized));
}

const LINT_DIRECTIVE =
  /^(?:oxlint|eslint)-(?:disable|enable)(?:-next-line|-line)?(?=\s|$)/;
const TS_DIRECTIVE = /^@ts-(?:expect-error|ignore|nocheck|check)(?=\s|$|:)/;
const PRAGMA =
  /^@(?:vitest-environment|jest-environment|jsxImportSource|jsxRuntime|jsx|jsxFrag)\s+\S+$/;
const VITEST_OPTIONS = /^@(?:vitest|jest)-environment-options\s+\{.*\}$/;
const ANNOTATION =
  /^(?:[@#]__PURE__|[@#]__NO_SIDE_EFFECTS__|@vite-ignore|prettier-ignore)$/;
const WEBPACK_MAGIC = /^webpack[A-Z][A-Za-z]*\s*:\s*\S.*$/;
const COVERAGE =
  /^(?:c8|v8|istanbul) ignore(?: (?:next|if|else|file|start|stop))?(?: \d+)?$/;
const BIOME = /^biome-ignore(?:-all|-start|-end)?\s+\S.*$/;
const SOURCE_MAP = /^[#@] sourceMappingURL=\S+$/;
const RELEASE_PLEASE =
  /^x-release-please-(?:(?:start-)?(?:version|major|minor|patch)|end)$/;
const TRIPLE_SLASH = /^\/ <(?:reference|amd-module|amd-dependency)\s[^>]*\/>$/;
const TRIPLE_SLASH_LOOSE =
  /^\/\s*<(?:reference|amd-module|amd-dependency)\s[^>]*\/>\s*$/;

function lintDirective(text: string): string | null {
  const head = LINT_DIRECTIVE.exec(text);
  if (!head) return null;
  const rest = text.slice(head[0].length);
  const description = rest.search(/\s--(?:\s|$)/);
  const rules = (description === -1 ? rest : rest.slice(0, description))
    .split(/\s*,\s*|\s+/)
    .filter(Boolean)
    .join(", ");
  return rules ? `${head[0]} ${rules}` : head[0];
}

function singleDirective(text: string): string | null {
  const trimmed = text.trim().replace(/\s+/g, " ");
  if (trimmed === "") return null;
  const lint = lintDirective(trimmed);
  if (lint) return lint;
  const ts = TS_DIRECTIVE.exec(trimmed);
  if (ts) return ts[0];
  if (
    PRAGMA.test(trimmed) ||
    VITEST_OPTIONS.test(trimmed) ||
    ANNOTATION.test(trimmed) ||
    WEBPACK_MAGIC.test(trimmed) ||
    COVERAGE.test(trimmed) ||
    BIOME.test(trimmed) ||
    SOURCE_MAP.test(trimmed) ||
    RELEASE_PLEASE.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function blockLines(value: string): string[] {
  return value
    .replace(/^\*+/, "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*\*?/, "").trim())
    .filter((line) => line !== "");
}

export function scriptCommentDirectives(
  kind: ScriptCommentKind,
  value: string,
): string[] {
  if (kind === "Line") {
    if (TRIPLE_SLASH_LOOSE.test(value)) {
      return [`/ ${value.slice(1).trim()}`];
    }
    const directive = singleDirective(value);
    return directive ? [directive] : [];
  }
  const lines = blockLines(value);
  const first = lines[0] ?? "";
  if (LINT_DIRECTIVE.test(first)) {
    const joined = lines.join(" ");
    const directive = singleDirective(
      /\s--(?:\s|$)/.test(joined) ? joined : first,
    );
    return directive ? [directive] : [];
  }
  if (TS_DIRECTIVE.test(first)) {
    const directive = singleDirective(first);
    return directive ? [directive] : [];
  }
  const directives: string[] = [];
  for (const line of lines) {
    if (LINT_DIRECTIVE.test(line) || TS_DIRECTIVE.test(line)) continue;
    const directive = singleDirective(line);
    if (directive) directives.push(directive);
  }
  return directives;
}

export function renderScriptDirective(
  kind: ScriptCommentKind,
  directive: string,
  opener: "/*" | "/**",
): string {
  if (kind === "Line")
    return `//${directive.startsWith("/") ? "" : " "}${directive}`;
  return `${opener} ${directive} */`;
}

export function isAllowedScriptComment(
  kind: ScriptCommentKind,
  value: string,
): boolean {
  if (kind === "Line") {
    if (TRIPLE_SLASH.test(value)) return true;
    const directive = singleDirective(value);
    return directive !== null && value === ` ${directive}`;
  }
  if (value.includes("\n")) return false;
  const directives = scriptCommentDirectives(kind, value);
  if (directives.length !== 1) return false;
  const inner = value.startsWith("*") ? value.slice(1) : value;
  return inner.trim() === directives[0];
}

const HASH_DIRECTIVE =
  /^(?:x-release-please-(?:(?:start-)?(?:version|major|minor|patch)|end)|syntax=\S+|escape=\S|check=\S.*|shellcheck\s+\S.*|yaml-language-server:\s*\S.*|prettier-ignore)$/;
const DOCKER_PARSER_DIRECTIVE = /^(?:syntax|escape|check)=/;

export function hashDirective(text: string): string | null {
  let trimmed = text.trim();
  if (trimmed.startsWith("shellcheck")) {
    trimmed = trimmed.replace(/\s+#.*$/, "");
  }
  return HASH_DIRECTIVE.test(trimmed) ? trimmed : null;
}

export function isDockerParserDirective(text: string): boolean {
  return DOCKER_PARSER_DIRECTIVE.test(text.trim());
}

const SQL_BLOCK_MARKER =
  /^ (?:BEGIN|END) (?:generated|verbatim): [A-Za-z0-9_.:-]+$/;
const DRIZZLE_BREAKPOINT = /^> statement-breakpoint$/;

export function sqlDirective(body: string): string | null {
  const text = body.trimEnd();
  return SQL_BLOCK_MARKER.test(text) || DRIZZLE_BREAKPOINT.test(text)
    ? text
    : null;
}

const MARKUP_DIRECTIVE =
  /^(?:prettier-ignore(?:-start|-end)?|app-head|app-html|x-release-please-(?:(?:start-)?(?:version|major|minor|patch)|end)|(?:BEGIN|END) GENERATED: [A-Za-z0-9_.:-]+|markdownlint-(?:disable|enable|capture|restore)(?:-next-line|-file|-line)?(?: [\w-]+)*)$/;

export function markupDirective(text: string): string | null {
  const trimmed = text.trim();
  return MARKUP_DIRECTIVE.test(trimmed) ? trimmed : null;
}

const STYLE_DIRECTIVE =
  /^(?:prettier-ignore|stylelint-(?:disable|enable)(?:-next-line|-line)?(?: [\w/-]+)*)$/;

export function styleDirective(text: string): string | null {
  const trimmed = text.trim();
  return STYLE_DIRECTIVE.test(trimmed) ? trimmed : null;
}

export const KEPT_DIRECTIVE_KINDS: readonly string[] = [
  "oxlint-disable, -line, -next-line, oxlint-enable (rule list only, the -- reason dropped)",
  "eslint-disable, -line, -next-line, eslint-enable (rule list only, the -- reason dropped)",
  "@ts-expect-error, @ts-ignore, @ts-nocheck, @ts-check (the text after them dropped)",
  "/// <reference ... />, <amd-module>, <amd-dependency>",
  "@vitest-environment, @vitest-environment-options, @jest-environment",
  "@jsxImportSource, @jsxRuntime, @jsx, @jsxFrag",
  "@__PURE__, #__PURE__, @__NO_SIDE_EFFECTS__, #__NO_SIDE_EFFECTS__",
  "@vite-ignore and webpack magic comments",
  "prettier-ignore (scripts, styles, YAML, Markdown and HTML)",
  "c8, v8 and istanbul ignore",
  "biome-ignore",
  "sourceMappingURL",
  "release-please annotations (x-release-please-start-version, x-release-please-end, ...)",
  "Dockerfile parser directives: # syntax=, # escape=, # check=",
  "# shellcheck",
  "# yaml-language-server",
  "Drizzle's --> statement-breakpoint",
  "SQL block markers read by the generators and tests: -- BEGIN generated: <name>, -- END generated: <name>, -- BEGIN verbatim: <name>, -- END verbatim: <name>",
  "Markdown generated-block markers: <!-- BEGIN GENERATED: <name> -->, <!-- END GENERATED: <name> -->",
  "markdownlint-* and stylelint-*",
  "the SSR outlets <!--app-head--> and <!--app-html--> that apps/site's prerender replaces",
  "shebang lines",
];
