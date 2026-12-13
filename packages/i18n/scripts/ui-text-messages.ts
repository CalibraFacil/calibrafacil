/**
 * Collects every `uiText("...")` literal of the shared packages into
 * `src/ui-text.generated.ts`, as Lingui `msg` descriptors, so `lingui extract`
 * puts them in the vocabulary catalog and `translateText` finds them.
 *
 *   pnpm --filter @calibra-facil/i18n gen:ui-text
 *
 * `ui-text-messages.test.ts` fails when the generated file is stale.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const PACKAGES_DIR = path.resolve(import.meta.dirname, "../..");
const SKIPPED_PACKAGES = new Set([
  "i18n",
  "node_modules",
  "oxlint-plugin-calibra",
]);
const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.(test|spec)\.tsx?$|\.fixtures\.ts$/;

export const GENERATED_PATH = path.resolve(
  import.meta.dirname,
  "../src/ui-text.generated.ts",
);

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

// `uiText(` as a call (not `.uiText(` or `myuiText(`), then one literal and
// an optional context literal: uiText("Recebido", "payment status").
const UI_TEXT_CALL = /(?<![\w$.])uiText\(/g;
const STRING = /("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\$]|\\.)*`)/
  .source;
const LITERAL = new RegExp(
  `^\\s*${STRING}\\s*(?:,\\s*${STRING})?\\s*,?\\s*\\)`,
);

/** `function uiText(` / `export function uiText(`: the definition, not a call. */
function isDeclaration(text: string, index: number): boolean {
  return /function\s+$/.test(text.slice(Math.max(0, index - 12), index));
}

function unquote(literal: string): string {
  const body = literal.slice(1, -1);
  return body.replace(
    /\\(u\{[0-9a-fA-F]+\}|u[0-9a-fA-F]{4}|x[0-9a-fA-F]{2}|.)/g,
    (_, escape: string) => {
      if (escape.startsWith("u{"))
        return String.fromCodePoint(Number.parseInt(escape.slice(2, -1), 16));
      if (escape.startsWith("u") && escape.length === 5)
        return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
      if (escape.startsWith("x"))
        return String.fromCharCode(Number.parseInt(escape.slice(1), 16));
      return escape === "n" ? "\n" : escape === "t" ? "\t" : escape;
    },
  );
}

export type UiTextLiteral = { text: string; context?: string; file: string };

/** Every `uiText("literal")` call, with the package-relative file it is in. */
export function collectUiTextLiterals(): UiTextLiteral[] {
  const found: UiTextLiteral[] = [];
  for (const pkg of readdirSync(PACKAGES_DIR, { withFileTypes: true })) {
    if (!pkg.isDirectory() || SKIPPED_PACKAGES.has(pkg.name)) continue;
    const src = path.join(PACKAGES_DIR, pkg.name, "src");
    let files: string[];
    try {
      files = sourceFiles(src);
    } catch {
      continue;
    }
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      if (!text.includes("uiText(") || file.endsWith("shared/src/ui-text.ts"))
        continue;
      const relative = path
        .relative(PACKAGES_DIR, file)
        .split(path.sep)
        .join("/");
      for (const call of text.matchAll(UI_TEXT_CALL)) {
        if (call.index !== undefined && isDeclaration(text, call.index))
          continue;
        const literal = LITERAL.exec(
          text.slice((call.index ?? 0) + call[0].length),
        );
        if (!literal) {
          throw new Error(
            `${relative}: uiText() takes one string literal, so it can be extracted`,
          );
        }
        const context =
          literal[2] === undefined ? undefined : unquote(literal[2]);
        found.push({
          text: unquote(literal[1] ?? ""),
          ...(context === undefined ? {} : { context }),
          file: relative,
        });
      }
    }
  }
  return found;
}

function templateLiteral(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/`/g, "\\`")
    .replace(/\$\{/g, "\\${");
}

export function renderGeneratedFile(
  literals: readonly UiTextLiteral[],
): string {
  const byKey = new Map<string, UiTextLiteral>();
  for (const literal of literals) {
    byKey.set(`${literal.context ?? ""}\u0004${literal.text}`, literal);
  }
  const unique = [...byKey.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, literal]) => literal);
  for (const { text } of unique) {
    if (/[{}]/.test(text)) {
      throw new Error(
        `uiText(${JSON.stringify(text)}): braces are ICU syntax; keep placeholders out of shared vocabulary`,
      );
    }
  }
  const lines = unique.map(({ text, context }) =>
    context === undefined
      ? `  msg\`${templateLiteral(text)}\`,`
      : `  msg({ message: ${JSON.stringify(text)}, context: ${JSON.stringify(context)} }),`,
  );
  return [
    "// Generated by `pnpm --filter @calibra-facil/i18n gen:ui-text` from every",
    '// `uiText("...")` literal of the shared packages. Do not edit by hand.',
    "// Never imported at run time: it exists so `lingui extract` gives each",
    "// literal a catalog entry, which `translateText` then finds by its text.",
    'import { msg } from "@lingui/core/macro";',
    "",
    "export const UI_TEXT_MESSAGES = [",
    ...lines,
    "];",
    "",
  ].join("\n");
}

if (import.meta.main) {
  const { writeFileSync } = await import("node:fs");
  const literals = collectUiTextLiterals();
  writeFileSync(GENERATED_PATH, renderGeneratedFile(literals));
  console.log(
    `${new Set(literals.map((l) => l.text)).size} uiText messages → ${path.relative(process.cwd(), GENERATED_PATH)}`,
  );
}
