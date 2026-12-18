import { readFileSync } from "node:fs";
import { FALLBACK_LOCALES, SOURCE_LOCALE, type Locale } from "./locales";

const CONTEXT_SEPARATOR = "\u0004";

export type PoCatalog = ReadonlyMap<string, string>;

function unquote(line: string): string {
  const value: unknown = JSON.parse(line.trim());
  return typeof value === "string" ? value : "";
}

export function poCatalogKey(text: string, context?: string): string {
  return context ? `${context}${CONTEXT_SEPARATOR}${text}` : text;
}

export function parsePoCatalog(text: string): PoCatalog {
  const entries = new Map<string, string>();
  for (const block of text.split(/\n\s*\n/)) {
    const fields: Record<string, string> = {};
    let current: string | null = null;
    for (const line of block.split("\n")) {
      const match = /^(msgctxt|msgid|msgstr) (".*")$/.exec(line);
      if (match?.[1] && match[2]) {
        current = match[1];
        fields[current] = unquote(match[2]);
      } else if (line.startsWith('"') && current) {
        fields[current] = `${fields[current] ?? ""}${unquote(line)}`;
      }
    }
    if (fields.msgid && fields.msgstr) {
      entries.set(poCatalogKey(fields.msgid, fields.msgctxt), fields.msgstr);
    }
  }
  return entries;
}

export type PoCatalogSource = (locale: Locale) => URL;

export function createPoCatalogReader(
  source: PoCatalogSource,
): (locale: Locale, text: string, context?: string) => string | undefined {
  const loaded = new Map<Locale, PoCatalog>();
  const catalog = (locale: Locale): PoCatalog => {
    const cached = loaded.get(locale);
    if (cached) return cached;
    let parsed: PoCatalog;
    try {
      parsed = parsePoCatalog(readFileSync(source(locale), "utf8"));
    } catch {
      parsed = new Map();
    }
    loaded.set(locale, parsed);
    return parsed;
  };
  return (locale, text, context) => {
    if (locale === SOURCE_LOCALE) return undefined;
    const key = poCatalogKey(text, context);
    for (const candidate of [locale, ...FALLBACK_LOCALES[locale]]) {
      const found = catalog(candidate).get(key);
      if (found) return found;
    }
    return undefined;
  };
}

const readVocabulary = createPoCatalogReader(
  (locale) => new URL(`./locales/${locale}.po`, import.meta.url),
);

export function vocabularyText(
  locale: Locale,
  text: string,
  context?: string,
): string {
  return readVocabulary(locale, text, context) ?? text;
}
