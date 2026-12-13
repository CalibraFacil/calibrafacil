/**
 * Batch translation of the catalogs: exports the messages a locale has not
 * translated yet as small JSON batches, and merges the translated batches
 * back into every catalog's `.po` file. Used to bring up `fr-CA` and `es`,
 * and for every top-up after new pt-BR strings land (docs/architecture/i18n.md).
 *
 *   pnpm i18n:extract
 *   pnpm --filter @calibra-facil/i18n translations export fr-CA /tmp/i18n-fr
 *   # translate /tmp/i18n-fr/batch-*.json into /tmp/i18n-fr/out/batch-*.json
 *   pnpm --filter @calibra-facil/i18n translations merge fr-CA /tmp/i18n-fr/out
 *   pnpm i18n:extract                      # re-writes the .po files in Lingui's format
 *   pnpm --filter @calibra-facil/i18n translations status
 *
 * A message is keyed by its context and its pt-BR text, so a message several
 * catalogs share (the portal and the lab app both say "Salvar") is exported
 * once and merged into all of them; one a catalog already translates is copied
 * to the others without being exported.
 *
 * Each exported batch is `{ locale, items: [{ key, context?, source, en?,
 * notes?, files }] }`, `source` the pt-BR message, `en` its English
 * translation for reference, `files` where it is used. A translated batch is a
 * JSON object `{ [key]: translation }`; keys it omits stay untranslated.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../../..");

/** Every catalog of lingui.config.ts (catalogs.test.ts checks the same list). */
const CATALOGS = [
  "packages/i18n/src/locales",
  "packages/ui/src/locales",
  "apps/web/src/locales",
  "apps/portal/src/locales",
  "apps/site/src/locales",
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

/** The blocks of a .po file, as written by Lingui (one blank line apart). */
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

/** Every translation `locale` already has, by message key, across catalogs. */
function knownTranslations(locale: string): Map<string, string> {
  const known = new Map<string, string>();
  for (const catalog of CATALOGS) {
    for (const entry of readPo(catalogFile(catalog, locale))) {
      if (entry.translation.trim()) known.set(keyOf(entry), entry.translation);
    }
  }
  return known;
}

/**
 * Writes `translations` (by message key) into the empty msgstr of every
 * catalog of `locale`. Returns how many entries were filled per catalog.
 */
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
      // The msgstr is one line (Lingui writes it so; a later
      // `pnpm i18n:extract` re-writes the whole file in its own format).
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
  notes?: string[];
  files: string[];
};

function exportBatches(locale: string, outDir: string, size: number): void {
  // Copy what another catalog already translates before exporting.
  const known = knownTranslations(locale);
  fillCatalogs(locale, known);

  const english = knownTranslations("en");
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
      pending.set(key, {
        key: `m${String(pending.size + 1).padStart(5, "0")}`,
        ...(entry.context ? { context: entry.context } : {}),
        source: entry.id,
        ...(en ? { en } : {}),
        ...(entry.notes.length > 0 ? { notes: entry.notes } : {}),
        files: [...entry.files],
      });
    }
  }

  mkdirSync(outDir, { recursive: true });
  // By the file that uses each message, so a batch holds whole screens and its
  // translator sees what a label sits next to.
  // oxlint-disable-next-line unicorn/no-array-sort -- sorts a fresh copy (the lib target has no toSorted)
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

/**
 * French typography (OQLF), applied on merge so a translator types plain
 * spaces: a no-break space before a colon and inside « », none before ; ? !
 * (Quebec practice), and the typographic apostrophe (a straight one before
 * `{` would start an ICU quote).
 */
function frenchTypography(text: string): string {
  return text
    .replace(/[ \u00a0]+([;?!])/g, "$1")
    .replace(/ :/g, "\u00a0:")
    .replace(/« /g, "«\u00a0")
    .replace(/ »/g, "\u00a0»")
    .replace(/'/g, "\u2019");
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
        locale.startsWith("fr") ? frenchTypography(translation) : translation,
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
  const locales = ["pt-BR", "en", "fr-CA", "es"];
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
