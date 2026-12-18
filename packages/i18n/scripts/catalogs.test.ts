import { readFileSync } from "node:fs";
import path from "node:path";
import {
  compileMessageOrThrow,
  type CompiledMessage,
} from "@lingui/message-utils/compileMessage";
import { describe, expect, it } from "vitest";
import { LOCALES, SOURCE_LOCALE } from "../src/locales";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const CATALOGS = [
  "packages/i18n/src/locales",
  "packages/ui/src/locales",
  "apps/web/src/locales",
  "apps/portal/src/locales",
  "apps/site/src/locales",
  "packages/email/src/locales",
];
const TRANSLATED_LOCALES = LOCALES.filter((locale) => locale !== SOURCE_LOCALE);
const EXACT_BRANCH_LOCALES = new Set([
  "fr-CA",
  "es",
  "de",
  "fr-FR",
  "it",
  "nl",
  "pl",
  "pt-PT",
]);
const POLISH_PLURAL_CATEGORIES = ["one", "few", "many", "other"];
const BRAZILIAN_ONLY_WORDS =
  /(?:^|[^\p{L}])(usuári[oa]s?|arquivos?|telas?|salvar|baixar|cadastr\p{L}*|registros?|equipes?|celular\p{L}*|contatos?|senhas?|planilhas?|treinamentos?|gerenciar|faturamento|nota fiscal|notas fiscais|você|vocês|econômic\p{L}*|eletrônic\p{L}*|recepção)(?![\p{L}])/iu;
const BRAZILIAN_PROPER_NAMES =
  /Cadastro de Pessoas Físicas|Cadastro Nacional da Pessoa Jurídica/gu;
const NAMES_A_BRAZILIAN_THING =
  /Inmetro|Cgcre|RBC|NF-?e|NFS-?e|CNPJ|CPF|Receita|Portaria|Brasil|ICP|Simples|Ipem|prefeitura|munic|SEFAZ|Sefaz|Lei /u;
const QUEBEC_ONLY_WORDS =
  /\b(?:courriels?|téléverse\w*|téléversement\w*|bons? de travail|cellulaire|fin de semaine)\b/iu;

type Entry = { context: string | null; id: string; translation: string };

function unquote(line: string): string {
  const value: unknown = JSON.parse(line.trim());
  return typeof value === "string" ? value : "";
}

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

function pluralCategories(
  message: CompiledMessage,
  found: string[][] = [],
): string[][] {
  for (const token of message) {
    if (typeof token === "string") continue;
    const [, type, format] = token;
    if (!format || typeof format !== "object") continue;
    if (type === "plural") found.push(Object.keys(format));
    for (const [key, branch] of Object.entries(format)) {
      if (key !== "offset" && Array.isArray(branch)) {
        pluralCategories(branch, found);
      }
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

  it("never puts a preposition straight before a country name", () => {
    const glued = source.filter(({ id }) =>
      /(?:^|\s)(?:em|no|na|nos|nas|de|do|da|dos|das|para|ao) \{countryName\}/iu.test(
        id,
      ),
    );
    expect(glued.map(({ id }) => id)).toEqual([]);
  });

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
      } catch {}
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

    it.runIf(locale.startsWith("fr"))(
      "writes the French typography of its country",
      () => {
        const wrong = entries.filter(({ translation }) =>
          locale === "fr-CA"
            ? /[ \u00a0\u202f][;?!]/.test(translation)
            : /(?:^|[^\u202f])[;?!](?:$|[\s"”»)<}])/.test(translation) ||
              / :/.test(translation),
        );
        expect(wrong.map(({ translation }) => translation)).toEqual([]);
      },
    );

    it.runIf(locale === "fr-FR")("uses France's words, not Quebec's", () => {
      const quebec = entries.filter(({ translation }) =>
        QUEBEC_ONLY_WORDS.test(translation),
      );
      expect(quebec.map(({ translation }) => translation)).toEqual([]);
    });

    it.runIf(locale === "pl")(
      "gives every Polish plural its one, few and many forms",
      () => {
        const incomplete: string[] = [];
        for (const { id, translation } of entries) {
          try {
            for (const keys of pluralCategories(
              compileMessageOrThrow(translation),
            )) {
              if (
                POLISH_PLURAL_CATEGORIES.some(
                  (category) => !keys.includes(category),
                )
              ) {
                incomplete.push(`${id} → ${translation}`);
              }
            }
          } catch {}
        }
        expect(incomplete).toEqual([]);
      },
    );

    it.runIf(locale === "pt-PT")(
      "uses Portugal's words, not Brazil's, outside Brazilian names",
      () => {
        const brazilian = entries.filter(({ id, translation }) => {
          const word = BRAZILIAN_ONLY_WORDS.exec(
            translation.replace(BRAZILIAN_PROPER_NAMES, ""),
          )?.[1];
          return (
            word !== undefined &&
            !(id.includes(word) && NAMES_A_BRAZILIAN_THING.test(id))
          );
        });
        expect(brazilian.map(({ translation }) => translation)).toEqual([]);
      },
    );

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
          } catch {}
        }
        expect(missing).toEqual([]);
      },
    );
  });
});
