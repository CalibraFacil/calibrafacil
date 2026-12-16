import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const REPO = join(import.meta.dirname, "../../../..");
const ROOTS = [
  "apps/api/src",
  "apps/worker/src",
  "packages/jobs-core/src",
  "packages/notifications/src",
  "packages/nfse/src",
];

const UNACCENTED = [
  "nao",
  "possivel",
  "disponivel",
  "responsavel",
  "solicitacao",
  "solicitacoes",
  "avaliacao",
  "operacao",
  "organizacao",
  "calibracao",
  "retificacao",
  "aprovacao",
  "execucao",
  "emissao",
  "permissao",
  "revisao",
  "orcamento",
  "servico",
  "tecnico",
  "metodo",
  "numero",
  "codigo",
  "usuario",
  "laboratorio",
  "padrao",
  "estao",
  "valido",
  "invalido",
];
const WORD = new RegExp(
  `(?<![\\w/._-])(${UNACCENTED.join("|")})(?![\\w/._-])`,
  "i",
);
const TEST_FILE = /\.(spec|test)\.tsx?$|^testing\.ts$/;
const LITERAL = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return entry.name === "node_modules" ? [] : sourceFiles(path);
    }
    return /\.tsx?$/.test(entry.name) && !TEST_FILE.test(entry.name)
      ? [path]
      : [];
  });
}

describe("server text is written in proper pt-BR", () => {
  it("no prose string drops the accents of a Portuguese word", () => {
    const offenders: string[] = [];
    for (const root of ROOTS) {
      for (const file of sourceFiles(join(REPO, root))) {
        const text = readFileSync(file, "utf8");
        for (const literal of text.match(LITERAL) ?? []) {
          if (!literal.includes(" ")) continue;
          const found = WORD.exec(literal);
          if (found) {
            offenders.push(
              `${relative(REPO, file)}: ${found[1]} in ${literal}`,
            );
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });
});
