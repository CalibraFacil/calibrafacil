import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  SYSTEM_ASSET_TYPES,
  SYSTEM_ASSET_TYPE_SLUGS,
  systemAssetTypeFieldLabel,
  systemAssetTypeOptions,
} from "@calibra-facil/shared/asset-type-catalog";
import { ASSET_TYPE_DOCUMENT_TEXT } from "@calibra-facil/documents";

const VOCABULARY = path.resolve(import.meta.dirname, "../../i18n/src/locales");

function readCatalog(language: string): Map<string, string> {
  const unquote = (line: string): string => {
    const value: unknown = JSON.parse(line);
    return typeof value === "string" ? value : "";
  };
  const entries = new Map<string, string>();
  const file = readFileSync(path.join(VOCABULARY, `${language}.po`), "utf8");
  for (const block of file.split(/\n\s*\n/)) {
    const fields: Record<string, string> = {};
    for (const line of block.split("\n")) {
      const match = /^(msgctxt|msgid|msgstr) (".*")$/.exec(line);
      if (match?.[1] && match[2]) fields[match[1]] = unquote(match[2]);
    }
    if (fields.msgctxt && fields.msgid) {
      entries.set(
        `${fields.msgctxt}\u0004${fields.msgid}`,
        fields.msgstr ?? "",
      );
    }
  }
  return entries;
}

describe("the asset-type document tables and the UI catalogs", () => {
  it.each(Object.entries(ASSET_TYPE_DOCUMENT_TEXT))(
    "%s prints what the UI catalog reads",
    (language, table) => {
      const catalog = readCatalog(language);
      const differences: string[] = [];
      for (const slug of SYSTEM_ASSET_TYPE_SLUGS) {
        const source = SYSTEM_ASSET_TYPES[slug];
        const entry = table[slug];
        const fields: Readonly<Record<string, string>> = entry.fields;
        const read = (text: string) =>
          catalog.get(`${source.context}\u0004${text}`);
        if (read(source.name) !== entry.name) differences.push(source.name);
        for (const key of Object.keys(source.fields)) {
          const label = systemAssetTypeFieldLabel(slug, key) ?? "";
          if (read(label) !== fields[key]) differences.push(`${slug}.${key}`);
          for (const option of systemAssetTypeOptions(slug, key)) {
            if (read(option) !== entry.options?.[key]?.[option]) {
              differences.push(`${slug}.${key}.${option}`);
            }
          }
        }
      }
      expect(differences).toEqual([]);
    },
  );
});
