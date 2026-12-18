import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const SCANNED_DIRS = [
  "packages/email/emails",
  "packages/email/src",
  "packages/auth/src",
  "packages/notifications/src",
  "packages/jobs-core/src",
  "apps/api/src",
  "apps/worker/src",
];
const SOURCE_FILE = /\.tsx?$/;
const TEST_FILE = /\.(test|spec)\.tsx?$|\.fixtures\.ts$|\.generated\.ts$/;
const USES_EMAIL_TEXT = /\bemailText\(/;
const RUNTIME_FILE = "packages/email/src/i18n.ts";

export const GENERATED_PATH = path.resolve(
  import.meta.dirname,
  "../src/messages.generated.ts",
);

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return files;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === "dist") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...sourceFiles(full));
    else if (SOURCE_FILE.test(entry.name) && !TEST_FILE.test(entry.name)) {
      files.push(full);
    }
  }
  return files;
}

const CALL = /(?<![\w$])(t|rich)\(/g;
const LITERAL = /^\s*("(?:[^"\\\n]|\\.)*")\s*[,)]/;

export type EmailMessage = { text: string; file: string };

export function collectEmailMessages(): EmailMessage[] {
  const found: EmailMessage[] = [];
  for (const dir of SCANNED_DIRS) {
    for (const file of sourceFiles(path.join(ROOT, dir))) {
      const source = readFileSync(file, "utf8");
      if (!USES_EMAIL_TEXT.test(source)) continue;
      const relative = path.relative(ROOT, file).split(path.sep).join("/");
      if (relative === RUNTIME_FILE) continue;
      for (const call of source.matchAll(CALL)) {
        const rest = source.slice((call.index ?? 0) + call[0].length);
        const literal = LITERAL.exec(rest);
        if (!literal?.[1]) {
          throw new Error(
            `${relative}: ${call[1]}() takes a double-quoted string literal first, so it can be extracted`,
          );
        }
        const text: unknown = JSON.parse(literal[1]);
        if (typeof text !== "string" || text === "") {
          throw new Error(`${relative}: empty e-mail message`);
        }
        found.push({ text, file: relative });
      }
    }
  }
  return found;
}

export function renderGeneratedFile(messages: readonly EmailMessage[]): string {
  const unique = [...new Set(messages.map(({ text }) => text))].sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );
  return [
    'import { msg } from "@lingui/core/macro";',
    "",
    "export const EMAIL_MESSAGES = [",
    ...unique.map((text) => `  msg({ message: ${JSON.stringify(text)} }),`),
    "];",
    "",
  ].join("\n");
}

if (import.meta.main) {
  const { writeFileSync } = await import("node:fs");
  const messages = collectEmailMessages();
  writeFileSync(GENERATED_PATH, renderGeneratedFile(messages));
  console.log(
    `${new Set(messages.map(({ text }) => text)).size} e-mail messages → ${path.relative(process.cwd(), GENERATED_PATH)}`,
  );
}
