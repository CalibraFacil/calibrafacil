import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FALLBACK_LOCALES, LOCALES, isLocale } from "../src/locales.ts";

const ROOT = path.resolve(import.meta.dirname, "../../..");

const CATALOGS = [
  "packages/i18n/src/locales",
  "packages/ui/src/locales",
  "apps/web/src/locales",
  "apps/portal/src/locales",
  "apps/site/src/locales",
  "packages/email/src/locales",
];

type PoEntry = {
  context: string | null;
  id: string;
  translation: string;
  notes: string[];
  files: string[];
};

function unquote(text: string): string {
  const value: unknown = JSON.parse(text.trim());
  return typeof value === "string" ? value : "";
}

function readBlocks(file: string): string[] {
  return readFileSync(file, "utf8").split(/\n\s*\n/);
}

function parseBlock(block: string): PoEntry | null {
  const fields: Record<string, string> = {};
  const notes: string[] = [];
  const files: string[] = [];
  let current: string | null = null;
  for (const line of block.split("\n")) {
    const match = /^(msgctxt|msgid|msgstr) (".*")$/.exec(line);
    if (match?.[1] && match[2]) {
      current = match[1];
      fields[current] = unquote(match[2]);
    } else if (line.startsWith('"') && current) {
      fields[current] = `${fields[current] ?? ""}${unquote(line)}`;
    } else if (line.startsWith("#. ")) {
      notes.push(line.slice(3));
    } else if (line.startsWith("#: ")) {
      files.push(...line.slice(3).split(" "));
    }
  }
  if (!fields.msgid) return null;
  return {
    context: fields.msgctxt ?? null,
    id: fields.msgid,
    translation: fields.msgstr ?? "",
    notes,
    files,
  };
}

function readPo(file: string): PoEntry[] {
  return readBlocks(file)
    .map(parseBlock)
    .filter((entry): entry is PoEntry => entry !== null);
}

function keyOf(entry: { context: string | null; id: string }): string {
  return `${entry.context ?? ""}\u0004${entry.id}`;
}

function catalogFile(catalog: string, locale: string): string {
  return path.join(ROOT, catalog, `${locale}.po`);
}

function knownTranslations(locale: string): Map<string, string> {
  const known = new Map<string, string>();
  for (const catalog of CATALOGS) {
    for (const entry of readPo(catalogFile(catalog, locale))) {
      if (entry.translation.trim()) known.set(keyOf(entry), entry.translation);
    }
  }
  return known;
}

function fillCatalogs(
  locale: string,
  translations: Map<string, string>,
): Record<string, number> {
  const filled: Record<string, number> = {};
  for (const catalog of CATALOGS) {
    const file = catalogFile(catalog, locale);
    let count = 0;
    const blocks = readBlocks(file).map((block) => {
      const entry = parseBlock(block);
      if (!entry || entry.translation.trim()) return block;
      const translation = translations.get(keyOf(entry));
      if (translation === undefined || !translation.trim()) return block;
      count += 1;
      const lines = block.split("\n");
      const start = lines.findIndex((line) => line.startsWith("msgstr "));
      let end = start + 1;
      while (end < lines.length && lines[end]?.startsWith('"')) end += 1;
      lines.splice(start, end - start, `msgstr ${JSON.stringify(translation)}`);
      return lines.join("\n");
    });
    writeFileSync(file, blocks.join("\n\n"));
    filled[catalog] = count;
  }
  return filled;
}

type ExportItem = {
  key: string;
  context?: string;
  source: string;
  en?: string;
  reference?: { locale: string; text: string };
  notes?: string[];
  files: string[];
};

function exportBatches(locale: string, outDir: string, size: number): void {
  const known = knownTranslations(locale);
  fillCatalogs(locale, known);

  const english = knownTranslations("en");
  const referenceLocale = isLocale(locale)
    ? FALLBACK_LOCALES[locale].find((candidate) => candidate !== "en")
    : undefined;
  const reference = referenceLocale
    ? knownTranslations(referenceLocale)
    : new Map<string, string>();
  const pending = new Map<string, ExportItem>();
  for (const catalog of CATALOGS) {
    const target = new Map(
      readPo(catalogFile(catalog, locale)).map((entry) => [
        keyOf(entry),
        entry.translation,
      ]),
    );
    for (const entry of readPo(catalogFile(catalog, "pt-BR"))) {
      const key = keyOf(entry);
      if (target.get(key)?.trim()) continue;
      const existing = pending.get(key);
      if (existing) {
        existing.files.push(...entry.files);
        continue;
      }
      const en = english.get(key);
      const referenceText = reference.get(key);
      pending.set(key, {
        key: `m${String(pending.size + 1).padStart(5, "0")}`,
        ...(entry.context ? { context: entry.context } : {}),
        source: entry.id,
        ...(en ? { en } : {}),
        ...(referenceLocale && referenceText
          ? { reference: { locale: referenceLocale, text: referenceText } }
          : {}),
        ...(entry.notes.length > 0 ? { notes: entry.notes } : {}),
        files: [...entry.files],
      });
    }
  }

  mkdirSync(outDir, { recursive: true });
  // oxlint-disable-next-line unicorn/no-array-sort
  const items = [...pending.values()].sort((a, b) =>
    (a.files[0] ?? "").localeCompare(b.files[0] ?? ""),
  );
  const index: Record<string, { context: string | null; source: string }> = {};
  for (const item of items) {
    index[item.key] = { context: item.context ?? null, source: item.source };
  }
  writeFileSync(
    path.join(outDir, "index.json"),
    `${JSON.stringify({ locale, index }, null, 1)}\n`,
  );
  let batch = 0;
  for (let start = 0; start < items.length; start += size) {
    batch += 1;
    const name = `batch-${String(batch).padStart(3, "0")}.json`;
    writeFileSync(
      path.join(outDir, name),
      `${JSON.stringify({ locale, items: items.slice(start, start + size) }, null, 1)}\n`,
    );
  }
  console.log(
    `${locale}: ${items.length} messages to translate in ${batch} batches of up to ${size} (${outDir}); index.json maps keys back`,
  );
}

function isStringRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function frenchTypography(text: string, locale: string): string {
  const beforeHighPunctuation =
    locale === "fr-CA"
      ? text.replace(/[ \u00a0\u202f]+([;?!])/g, "$1")
      : text.replace(/[ \u00a0\u202f]+([;?!])/g, "\u202f$1");
  return beforeHighPunctuation
    .replace(/ :/g, "\u00a0:")
    .replace(/(\d) %/g, "$1\u00a0%")
    .replace(/« /g, "«\u00a0")
    .replace(/ »/g, "\u00a0»")
    .replace(/'/g, "\u2019");
}

const TYPOGRAPHIC_APOSTROPHE_LOCALES = new Set([
  "de",
  "it",
  "nl",
  "pl",
  "pt-PT",
]);

function typography(text: string, locale: string): string {
  if (locale.startsWith("fr")) return frenchTypography(text, locale);
  if (TYPOGRAPHIC_APOSTROPHE_LOCALES.has(locale)) {
    return text.replace(/'/g, "\u2019");
  }
  return text;
}

function mergeBatches(locale: string, dir: string, indexFile: string): void {
  const indexData: unknown = JSON.parse(readFileSync(indexFile, "utf8"));
  if (!isStringRecord(indexData) || !isStringRecord(indexData.index)) {
    throw new Error(`${indexFile} is not an export index`);
  }
  const translations = new Map<string, string>();
  let read = 0;
  for (const name of readdirSync(dir).filter((file) =>
    file.endsWith(".json"),
  )) {
    const data: unknown = JSON.parse(
      readFileSync(path.join(dir, name), "utf8"),
    );
    if (!isStringRecord(data)) throw new Error(`${name} is not an object`);
    for (const [key, translation] of Object.entries(data)) {
      const entry = indexData.index[key];
      if (!isStringRecord(entry) || typeof entry.source !== "string") {
        throw new Error(`${name}: unknown key ${key}`);
      }
      if (typeof translation !== "string") {
        throw new Error(`${name}: ${key} is not a string`);
      }
      const context = typeof entry.context === "string" ? entry.context : null;
      translations.set(
        keyOf({ context, id: entry.source }),
        typography(translation, locale),
      );
      read += 1;
    }
  }
  const filled = fillCatalogs(locale, translations);
  console.log(`${locale}: ${read} translations read from ${dir}`);
  for (const [catalog, count] of Object.entries(filled)) {
    console.log(`  ${catalog}: ${count} filled`);
  }
}

function status(): void {
  const locales = LOCALES;
  for (const catalog of CATALOGS) {
    const counts = locales.map((locale) => {
      const entries = readPo(catalogFile(catalog, locale));
      const done = entries.filter((entry) => entry.translation.trim()).length;
      return locale === "pt-BR"
        ? `${locale} ${entries.length}`
        : `${locale} ${done}/${entries.length}`;
    });
    console.log(`${catalog}: ${counts.join(", ")}`);
  }
}

const [command, locale, target, extra] = process.argv.slice(2);
if (command === "export" && locale && target) {
  exportBatches(locale, path.resolve(target), Number(extra ?? 200));
} else if (command === "merge" && locale && target) {
  mergeBatches(
    locale,
    path.resolve(target),
    path.resolve(extra ?? path.join(target, "..", "index.json")),
  );
} else if (command === "status") {
  status();
} else {
  console.error(
    "usage: translations export <locale> <dir> [batch size]\n" +
      "       translations merge <locale> <dir of translated batches> [index.json]\n" +
      "       translations status",
  );
  process.exitCode = 1;
}
