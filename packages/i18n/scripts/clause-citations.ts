import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { findClauseCitation } from "@calibra-facil/shared/clause-citations";

const ROOT = path.resolve(import.meta.dirname, "../../..");

export const SOURCE_CATALOGS = [
  "packages/i18n/src/locales/pt-BR.po",
  "packages/ui/src/locales/pt-BR.po",
  "apps/web/src/locales/pt-BR.po",
  "apps/portal/src/locales/pt-BR.po",
  "apps/site/src/locales/pt-BR.po",
];

const EMAIL_TEMPLATES = "packages/email/emails";

const REFERENCE_REGISTRY_FILES = new Set([
  "packages/shared/src/standard-references.ts",
]);

type SourceMessage = { id: string; files: string[] };

function unquote(line: string): string {
  const value: unknown = JSON.parse(line.trim());
  return typeof value === "string" ? value : "";
}

function readSourceMessages(file: string): SourceMessage[] {
  const messages: SourceMessage[] = [];
  for (const block of readFileSync(file, "utf8").split(/\n\s*\n/)) {
    let id: string | null = null;
    let inId = false;
    const files: string[] = [];
    for (const line of block.split("\n")) {
      if (line.startsWith("#: ")) {
        files.push(
          ...line
            .slice(3)
            .split(" ")
            .map((ref) => ref.replace(/:\d+$/, "")),
        );
      } else if (line.startsWith("msgid ")) {
        id = unquote(line.slice(6));
        inId = true;
      } else if (line.startsWith('"') && inId) {
        id = `${id ?? ""}${unquote(line)}`;
      } else {
        inId = false;
      }
    }
    if (id) messages.push({ id, files });
  }
  return messages;
}

export function isRegistryMessage({ files }: SourceMessage): boolean {
  return (
    files.length > 0 &&
    files.every((file) => REFERENCE_REGISTRY_FILES.has(file))
  );
}

export function catalogCitations(catalog: string): string[] {
  return readSourceMessages(path.join(ROOT, catalog))
    .filter((message) => !isRegistryMessage(message))
    .flatMap(({ id }) => {
      const citation = findClauseCitation(id);
      return citation ? [`${catalog}: “${citation}” in “${id}”`] : [];
    });
}

function templateFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return templateFiles(full);
    return /\.tsx?$/.test(entry.name) &&
      !/\.(spec|test)\.tsx?$/.test(entry.name)
      ? [full]
      : [];
  });
}

export function emailTemplateCitations(): string[] {
  return templateFiles(path.join(ROOT, EMAIL_TEMPLATES)).flatMap((file) => {
    const text = readFileSync(file, "utf8").replace(/\s+/g, " ");
    const citation = findClauseCitation(text);
    return citation ? [`${path.relative(ROOT, file)}: “${citation}”`] : [];
  });
}
