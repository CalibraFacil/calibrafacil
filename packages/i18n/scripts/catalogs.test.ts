import { readFileSync } from "node:fs";
import path from "node:path";
import {
  compileMessageOrThrow,
  type CompiledMessage,
} from "@lingui/message-utils/compileMessage";
import { describe, expect, it } from "vitest";

// Every catalog of lingui.config.ts. pt-BR is the source; each other locale
// must translate every message, with valid ICU and the same placeholders, so
// a new pt-BR string never ships to an English, French or Spanish reader as
// pt-BR by accident.
const ROOT = path.resolve(import.meta.dirname, "../../..");
const CATALOGS = [
  "packages/i18n/src/locales",
  "packages/ui/src/locales",
  "apps/web/src/locales",
  "apps/portal/src/locales",
  "apps/site/src/locales",
];
const TRANSLATED_LOCALES = ["en", "fr-CA", "es"];
// Locales whose plurals keep every exact branch of the source ("=0"): French
// puts 0 in "one" like pt-BR, Spanish puts it in "other"; both name it.
const EXACT_BRANCH_LOCALES = new Set(["fr-CA", "es"]);

type Entry = { context: string | null; id: string; translation: string };

function unquote(line: string): string {
  const value: unknown = JSON.parse(line.trim());
  return typeof value === "string" ? value : "";
}

/** Entries of a .po file (msgctxt / msgid / msgstr, with continuation lines). */
function readPo(file: string): Entry[] {
  const entries: Entry[] = [];
  for (const block of readFileSync(file, "utf8").split(/\n\s*\n/)) {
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
    if (fields.msgid) {
      entries.push({
        context: fields.msgctxt ?? null,
        id: fields.msgid,
        translation: fields.msgstr ?? "",
      });
    }
  }
  return entries;
}

/** The argument names a compiled message uses ({name}, plural/select variables). */
function argumentNames(message: CompiledMessage, names = new Set<string>()) {
  for (const token of message) {
    if (typeof token === "string") continue;
    const [name, , format] = token;
    names.add(name);
    if (format && typeof format === "object") {
      for (const [key, branch] of Object.entries(format)) {
        if (key !== "offset" && Array.isArray(branch)) {
          argumentNames(branch, names);
        }
      }
    }
  }
  return names;
}

/** The exact plural branches ("count:0") and select branches a message names. */
function exactBranches(message: CompiledMessage, found = new Set<string>()) {
  for (const token of message) {
    if (typeof token === "string") continue;
    const [name, type, format] = token;
    if (!format || typeof format !== "object") continue;
    for (const [key, branch] of Object.entries(format)) {
      if (key === "offset" || !Array.isArray(branch)) continue;
      if (type === "plural" && /^=?\d+$/.test(key)) {
        found.add(`${name}:${key.replace("=", "")}`);
      }
      exactBranches(branch, found);
    }
  }
  return found;
}

function sorted(names: Set<string>): string[] {
  return [...names].sort();
}

describe.each(CATALOGS)("%s", (catalog) => {
  const source = readPo(path.join(ROOT, catalog, "pt-BR.po"));

  it("compiles every pt-BR message", () => {
    expect(source.length).toBeGreaterThan(50);
    const broken = source.filter(({ id }) => {
      try {
        compileMessageOrThrow(id);
        return false;
      } catch {
        return true;
      }
    });
    expect(broken.map(({ id }) => id)).toEqual([]);
  });

  // pt-BR's plural rules put 0 in "one" ("0 instrumento"), so every pt-BR
  // plural with a "one" form also names 0 exactly: plural(n, { 0: '0 itens',
  // one: '# item', other: '# itens' }).
  it("gives every pt-BR plural with a one form an exact 0 form", () => {
    const missingZero: string[] = [];
    const visit = (message: CompiledMessage, id: string) => {
      for (const token of message) {
        if (typeof token === "string") continue;
        const [, type, format] = token;
        if (!format || typeof format !== "object") continue;
        const branches = Object.entries(format);
        if (
          type === "plural" &&
          branches.some(([key]) => key === "one") &&
          !branches.some(([key]) => key === "=0" || key === "0")
        ) {
          missingZero.push(id);
        }
        for (const [key, branch] of branches) {
          if (key !== "offset" && Array.isArray(branch)) visit(branch, id);
        }
      }
    };
    for (const { id } of source) {
      try {
        visit(compileMessageOrThrow(id), id);
      } catch {
        // Reported by "compiles every pt-BR message".
      }
    }
    expect(missingZero).toEqual([]);
  });

  describe.each(TRANSLATED_LOCALES)("%s", (locale) => {
    const entries = readPo(path.join(ROOT, catalog, `${locale}.po`));

    it("has the same messages as pt-BR (run pnpm i18n:extract)", () => {
      const key = ({ context, id }: Entry) => `${context ?? ""}\u0004${id}`;
      expect(entries.map(key).sort()).toEqual(source.map(key).sort());
    });

    it("translates every message", () => {
      const missing = entries.filter(({ translation }) => !translation.trim());
      expect(missing.map(({ id }) => id)).toEqual([]);
    });

    it("keeps valid ICU and the source's placeholders", () => {
      const mismatched: string[] = [];
      for (const { id, translation } of entries) {
        if (!translation) continue;
        try {
          const expected = sorted(argumentNames(compileMessageOrThrow(id)));
          const actual = sorted(
            argumentNames(compileMessageOrThrow(translation)),
          );
          if (expected.join() !== actual.join()) {
            mismatched.push(`${id} → ${translation}`);
          }
        } catch {
          mismatched.push(`${id} → ${translation} (invalid ICU)`);
        }
      }
      expect(mismatched).toEqual([]);
    });

    it.runIf(EXACT_BRANCH_LOCALES.has(locale))(
      "keeps every exact plural branch of the source (=0)",
      () => {
        const missing: string[] = [];
        for (const { id, translation } of entries) {
          try {
            const expected = exactBranches(compileMessageOrThrow(id));
            const actual = exactBranches(compileMessageOrThrow(translation));
            const lost = [...expected].filter((branch) => !actual.has(branch));
            if (lost.length > 0) missing.push(`${id} → ${translation}`);
          } catch {
            // Reported by "keeps valid ICU and the source's placeholders".
          }
        }
        expect(missing).toEqual([]);
      },
    );
  });
});
