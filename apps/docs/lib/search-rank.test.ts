import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { fixtureBlocks } from "./search-rank.fixture.ts";
import {
  buildIndex,
  dropDuplicateCards,
  extractBlocks,
  fold,
  highlightPattern,
  parseQuery,
  rankPages,
  stem,
  type SearchIndex,
} from "./search-rank.ts";

// lib/search-rank.fixture.ts is the built index with the paragraphs cut
// (pnpm search:fixture); out/search-index.json is the real thing, there once
// the docs are built.
const index = buildIndex(fixtureBlocks);
const builtIndexFile = new URL("../out/search-index.json", import.meta.url);
// While the pages are rewritten (docs/docs-rewrite-plan.md) the built index
// holds stubs and new titles, so the claims below hold only on the fixture,
// the index as it was before the rewrite. When the rewrite merges: rewrite
// the claims for the new pages, run `pnpm search:fixture`, and drop this.
const REWRITE_IN_PROGRESS = true;
const builtIndex =
  !REWRITE_IN_PROGRESS && existsSync(builtIndexFile)
    ? buildIndex(
        extractBlocks(JSON.parse(readFileSync(builtIndexFile, "utf8"))),
      )
    : null;

/** The titles of the first `count` pages for a query. */
function titlesOf(on: SearchIndex, query: string, count = 3): string[] {
  return rankPages(on, query)
    .slice(0, count)
    .map((ranked) => ranked.page.content);
}

function top(query: string, count = 3): string[] {
  return titlesOf(index, query, count);
}

// What a reader types and the page they mean. The same claims run on the
// fixture and on the built index, so the fixture cannot drift from the docs.
type Claim = {
  query: string;
  /** The page first in the results. */
  first?: string;
  /** The page first in the results is named so. */
  firstMatches?: RegExp;
  /** Pages that all show up among the first `within`. */
  among?: { within: number; titles: string[] };
  /** Every one of the first `within` pages is named so. */
  everyMatches?: { within: number; pattern: RegExp };
  /** The docs do not answer it: no page at all. */
  empty?: true;
};

const SINGLE_WORDS: [string, string][] = [
  ["certificado", "Certificados de calibração"],
  ["padrões", "Padrões de referência"],
  ["padroes", "Padrões de referência"],
  ["incerteza", "Cálculos de incerteza"],
  ["webhook", "Webhooks"],
  ["capa", "Ações corretivas (CAPA)"],
  ["sso", "Acesso, SSO e API"],
  ["portal do cliente", "Portal do cliente"],
  ["rastreabilidade", "Rastreabilidade"],
  ["nao conformidade", "Não conformidades"],
  ["não conformidade", "Não conformidades"],
];

const CLAIMS: Claim[] = [
  ...SINGLE_WORDS.map(([query, first]): Claim => ({ query, first })),
  // A verb is the page named for the thing.
  { query: "emitir certificado", first: "Emissão do certificado" },
  { query: "como emitir um certificado", first: "Emissão do certificado" },
  {
    query: "verificar certificado",
    first: "Verificação pública de certificados",
  },
  { query: "cadastrar instrumento", first: "Ativos e instrumentos" },
  {
    query: "calibrar instrumento",
    among: { within: 4, titles: ["Visão geral das ordens de calibração"] },
    everyMatches: { within: 3, pattern: /calibra|instrumento/i },
  },
  { query: "aprovar calibração", first: "Aprovação e certificados" },
  { query: "quem pode aprovar", first: "Permissões" },
  { query: "login", first: "Acesso, SSO e API" },
  // The name of a section is searchable.
  {
    query: "primeiros passos",
    among: { within: 2, titles: ["Acesso, SSO e API", "Painel inicial"] },
  },
  // An acronym is what it stands for.
  { query: "OS", first: "Ordens de serviço" },
  { query: "NC", first: "Não conformidades" },
  // The coverage factor, written as a certificate writes it.
  { query: "k=2", first: "Cálculos de incerteza" },
  { query: "k = 2", first: "Cálculos de incerteza" },
  { query: "k=2,58", first: "Cálculos de incerteza" },
  { query: "fator k", first: "Cálculos de incerteza" },
  // A role named alone asks for the permissions.
  { query: "admin", among: { within: 3, titles: ["Permissões"] } },
  { query: "owner", among: { within: 3, titles: ["Permissões"] } },
  // A word the index does not have is its nearest word.
  { query: "incertesa", first: "Cálculos de incerteza" },
  { query: "certifcado", firstMatches: /certificado/i },
  { query: "certficado", firstMatches: /certificado/i },
  { query: "calibrcao", firstMatches: /calibra/i },
  // A related concept: the section on the effective degrees of freedom.
  { query: "welch satterthwaite", first: "Cálculos de incerteza" },
  // The decision rule is a section of the acceptance criteria page.
  { query: "regra de decisão", first: "Critérios de aceitação e incerteza" },
  { query: "regra de decisao", first: "Critérios de aceitação e incerteza" },
  { query: "banda de guarda", first: "Critérios de aceitação e incerteza" },
  { query: "aceitação simples", first: "Critérios de aceitação e incerteza" },
  { query: "ILAC-G8", first: "Critérios de aceitação e incerteza" },
  { query: "ilac g8", first: "Critérios de aceitação e incerteza" },
  // The desktop app and what works without the internet.
  { query: "desktop offline", first: "Aplicativo desktop e modo offline" },
  { query: "modo offline", first: "Aplicativo desktop e modo offline" },
  { query: "aplicativo desktop", first: "Aplicativo desktop e modo offline" },
  // What the docs do not answer finds nothing, not the landing page or a page
  // that has the words in different sections.
  // The product has no two-factor sign-in: the docs do not answer it.
  { query: "2fa", empty: true },
  { query: "dois fatores", empty: true },
  // Hosting and the code's design live in the repository: the landing
  // page's cards are the results that lead there.
  { query: "docker", first: "Hospedar o seu próprio" },
  { query: "backup", first: "Hospedar o seu próprio" },
  { query: "backups", first: "Hospedar o seu próprio" },
  { query: "hospedar", first: "Hospedar o seu próprio" },
  { query: "instalar", first: "Hospedar o seu próprio" },
  { query: "deployment", first: "Hospedar o seu próprio" },
  { query: "hospedar o seu próprio", first: "Hospedar o seu próprio" },
  // The words the hosting card is searched by (its `keywords`).
  { query: "docker compose", first: "Hospedar o seu próprio" },
  { query: "backup postgres", first: "Hospedar o seu próprio" },
  { query: "backup do banco", first: "Hospedar o seu próprio" },
  { query: "self-hosted", first: "Hospedar o seu próprio" },
  { query: "self hosted", first: "Hospedar o seu próprio" },
  { query: "hospedagem própria", first: "Hospedar o seu próprio" },
  { query: "rodar em servidor", first: "Hospedar o seu próprio" },
  { query: "postgres", first: "Hospedar o seu próprio" },
  { query: "github", among: { within: 2, titles: ["Hospedar o seu próprio"] } },
  { query: "arquitetura", first: "Entender a arquitetura" },
  { query: "integrar por api", first: "Integrar por API" },
  // The visits page: the trip to the customer's site.
  { query: "visita", first: "Visitas" },
  { query: "visita no local", first: "Visitas" },
  { query: "reagendar visita", first: "Visitas" },
  // A verb of data in and out is the noun the docs use.
  { query: "exportar", first: "Permissões" },
  { query: "exportação", first: "Permissões" },
  {
    query: "importar certificado",
    among: { within: 2, titles: ["Certificados e assinatura digital"] },
  },
  { query: "excluir conta", first: "Permissões" },
  { query: "excluir a conta", first: "Permissões" },
  // What the docs call a test, the reader may call an "ensaio".
  { query: "ensaio de proficiência", first: "Competências do pessoal" },
  { query: "teste de proficiência", first: "Competências do pessoal" },
  // A hyphen after a lone "e" joins the word.
  { query: "e-mail", first: "Notificações" },
  { query: "email", first: "Notificações" },
  // What the reader calls the certificate.
  { query: "laudo", first: "Certificados de calibração" },
  { query: "laudos", first: "Certificados de calibração" },
  // The product's name is the landing page, not the ISO pages that mention it.
  { query: "calibra fácil", first: "Bem-vindo ao CalibraFácil" },
  { query: "calibrafacil", first: "Bem-vindo ao CalibraFácil" },
  { query: "calibra-facil", first: "Bem-vindo ao CalibraFácil" },
  // A word being typed is still the start of "calibração".
  { query: "calibra", everyMatches: { within: 3, pattern: /calibra/i } },
  // The API key is the "chave de API".
  { query: "chave", first: "Autenticação da API" },
  { query: "key", first: "Autenticação da API" },
  { query: "api key", first: "Autenticação da API" },
  { query: "chave de api", first: "Autenticação da API" },
  // What a role can do asks for the permissions.
  { query: "técnico pode cancelar", first: "Permissões" },
  { query: "técnicos podem cancelar", first: "Permissões" },
  { query: "operador pode converter", first: "Permissões" },
  { query: "administrador pode aprovar", first: "Permissões" },
  { query: "admin pode aprovar", first: "Permissões" },
  { query: "owner pode", first: "Permissões" },
  { query: "proprietário pode", first: "Permissões" },
];

function checkClaim(on: SearchIndex, claim: Claim) {
  const { query, first, firstMatches, among, everyMatches, empty } = claim;
  const found = titlesOf(on, query, 10);
  const shown = `${query} → ${found.slice(0, 4).join(" | ")}`;
  if (empty) assert.deepEqual(found, [], shown);
  if (first !== undefined) assert.equal(found[0], first, shown);
  if (firstMatches) assert.match(found[0] ?? "", firstMatches, shown);
  if (among) {
    const head = new Set(found.slice(0, among.within));
    for (const title of among.titles) assert.ok(head.has(title), shown);
  }
  if (everyMatches) {
    for (const title of found.slice(0, everyMatches.within)) {
      assert.match(title, everyMatches.pattern, shown);
    }
  }
}

/** The words that stand in for those of a query. */
function alternatives(query: string): string[] {
  return parseQuery(query).tokens.flatMap(
    (token) => token.alternatives?.words ?? [],
  );
}

describe("words", () => {
  test("fold drops accents and case", () => {
    assert.equal(
      fold("Calibração Não Conformidade"),
      "calibracao nao conformidade",
    );
  });

  test("the stem joins singular and plural", () => {
    const pairs = [
      ["ordem", "ordens"],
      ["servico", "servicos"],
      ["calibracao", "calibracoes"],
      ["padrao", "padroes"],
      ["certificado", "certificados"],
      ["grau", "graus"],
      ["valor", "valores"],
      ["nivel", "niveis"],
    ];
    for (const [singular, plural] of pairs) {
      assert.equal(stem(singular), stem(plural), `${singular}/${plural}`);
    }
  });

  test("stopwords and one-letter words do not score but stay in the phrase", () => {
    const parsed = parseQuery("incerteza tipo A");
    assert.deepEqual(
      parsed.tokens.map((token) => token.stem),
      ["incerteza", "tipo"],
    );
    assert.deepEqual(parsed.phrase, ["incerteza", "tipo", "a"]);
    assert.deepEqual(
      parseQuery("ordem de serviço").tokens.map((token) => token.stem),
      ["ordem", "servico"],
    );
  });

  test("a query of only stopwords asks for nothing", () => {
    for (const query of [
      "de",
      "a",
      "quem",
      "pode",
      "podem",
      "de a o",
      "o que",
    ]) {
      assert.equal(parseQuery(query).tokens.length, 0, query);
      assert.deepEqual(rankPages(index, query), [], query);
    }
    // They still count when a word comes with them.
    assert.ok(parseQuery("ordem de serviço").tokens.length > 0);
    assert.ok(rankPages(index, "quem pode").length > 0);
  });

  test("the verb and the noun of data in and out are one word", () => {
    const pairs = [
      ["exportar", "exportacao"],
      ["exportado", "exportacoes"],
      ["importar", "importacao"],
      ["excluir", "exclusao"],
      ["excluido", "exclusoes"],
    ];
    for (const [verb, noun] of pairs) {
      assert.equal(stem(verb ?? ""), stem(noun ?? ""), `${verb}/${noun}`);
    }
    // "importante" and "exclusivo" are other words.
    assert.notEqual(stem("importante"), stem("importar"));
    assert.notEqual(stem("exclusivo"), stem("excluir"));
  });

  test("k = 2 is the coverage factor, with or without spaces and decimals", () => {
    for (const query of ["k=2", "k = 2", "K=2,58", "k = 1.96"]) {
      assert.deepEqual(
        parseQuery(query).words,
        ["fator", "de", "abrangencia"],
        query,
      );
    }
    // "k" in a sentence is not the factor.
    assert.ok(!parseQuery("fator k").words.includes("abrangencia"));
  });

  test("a role named alone asks for the permissions, a role with a verb keeps its words", () => {
    for (const query of ["admin", "Administrador", "owner", "proprietário"]) {
      assert.ok(parseQuery(query).words.includes("permissao"), query);
    }
    // "Técnico" is also the people of the competence records.
    assert.ok(!parseQuery("técnico").words.includes("permissao"));
    assert.deepEqual(parseQuery("admin aprovar").words, ["admin", "aprovar"]);
  });

  test("2fa is the words it stands for, in any case and place", () => {
    for (const query of ["2fa", "2FA", "ativar 2fa"]) {
      const { words } = parseQuery(query);
      assert.ok(words.includes("dois") && words.includes("fatores"), query);
      assert.ok(!words.includes("2fa"), query);
    }
  });

  test("the short names of the roles stand for the roles", () => {
    assert.ok(alternatives("admin").includes("administrador"));
    assert.ok(alternatives("owner").includes("proprietario"));
    assert.ok(alternatives("ensaio").includes("teste"));
  });

  test("highlighting does not mark the words that only look like these verbs", () => {
    const pattern = highlightPattern("importar");
    assert.ok(pattern);
    assert.equal("importante".match(pattern), null);
    const excluir = highlightPattern("excluir");
    assert.ok(excluir);
    assert.equal("exclusivo".match(excluir), null);
    assert.ok("Importação do certificado".match(pattern));
    assert.ok("exclusão da conta".match(excluir));
  });
});

describe("single words keep naming their page", () => {
  for (const [query, title] of SINGLE_WORDS) {
    test(`${query} → ${title}`, () => {
      assert.equal(top(query, 1)[0], title);
    });
  }

  test("the landing page does not win for a word every section mentions", () => {
    assert.notEqual(top("certificado", 1)[0], "Bem-vindo ao CalibraFácil");
  });
});

describe("multi-word queries", () => {
  test("ordem de serviço → Ordens de serviço, not the service catalog", () => {
    assert.equal(top("ordem de serviço", 1)[0], "Ordens de serviço");
  });

  test("ordem de servico (no accents) → the same", () => {
    assert.deepEqual(top("ordem de servico"), top("ordem de serviço"));
    assert.equal(top("ordem de servico", 1)[0], "Ordens de serviço");
  });

  test("ordens de calibração → the calibration orders page, not service orders", () => {
    assert.equal(
      top("ordens de calibração", 1)[0],
      "Visão geral das ordens de calibração",
    );
  });

  test("incerteza tipo a → the uncertainty calculations (Incerteza Tipo A heading)", () => {
    assert.equal(top("incerteza tipo a", 1)[0], "Cálculos de incerteza");
  });

  test("tipo a → the uncertainty calculations", () => {
    assert.equal(top("tipo a", 1)[0], "Cálculos de incerteza");
  });

  test("graus de liberdade → the uncertainty calculations, without non-conformities", () => {
    const titles = top("graus de liberdade", 3);
    assert.equal(titles[0], "Cálculos de incerteza");
    assert.ok(!titles.includes("Não conformidades"), titles.join(", "));
  });

  test("fator de abrangencia → the uncertainty calculations, without non-conformities", () => {
    const titles = top("fator de abrangencia", 3);
    assert.equal(titles[0], "Cálculos de incerteza");
    assert.ok(!titles.includes("Não conformidades"), titles.join(", "));
  });

  test("a page covering every word beats one repeating a single word", () => {
    const titles = top("assinatura digital certificado", 1);
    assert.equal(titles[0], "Certificados e assinatura digital");
  });

  test("the word being typed matches by prefix, a finished one does not", () => {
    assert.equal(top("rastreabil", 1)[0], "Rastreabilidade");
    assert.equal(rankPages(index, "rastreabil ").length, 0);
  });

  test("an empty or nonsense query finds nothing", () => {
    assert.deepEqual(rankPages(index, "   "), []);
    assert.deepEqual(rankPages(index, "zzzqqq"), []);
  });

  test("a page returns its best blocks", () => {
    const [first] = rankPages(index, "incerteza tipo a");
    assert.ok(first);
    assert.equal(first.blocks[0]?.content.startsWith("Incerteza Tipo A"), true);
    assert.ok(first.blocks.length <= 4);
  });
});

describe("what is listed", () => {
  test("a page far below the best one is left out", () => {
    const pages = rankPages(index, "certificado");
    const best = pages[0]?.score ?? 0;
    assert.ok(best > 0);
    for (const { score } of pages) assert.ok(score >= best * 0.18);
  });

  test("a word only the landing page's cards name lists the card, not the landing page", () => {
    for (const query of ["docker", "backup", "hospedar"]) {
      const [first, ...rest] = rankPages(index, query);
      assert.equal(first?.page.content, "Hospedar o seu próprio", query);
      assert.equal(first?.page.external, true, query);
      assert.match(first?.page.url ?? "", /DEPLOYMENT\.md$/, query);
      assert.ok(
        rest.every(({ page }) => page.url !== "/"),
        query,
      );
    }
  });

  test("the landing page never outranks the page a word names", () => {
    for (const query of ["certificado", "calibração", "api", "webhook"]) {
      const pages = rankPages(index, query);
      const landing = pages.findIndex(({ page }) => page.url === "/");
      const best = pages[0];
      if (landing !== -1) assert.ok(landing > 0, query);
      assert.notEqual(best?.page.url, "/", query);
    }
  });

  test("a card that leads to a listed page is dropped, one that leaves the docs stays", () => {
    const ranked = rankPages(index, "api");
    const card = ranked.find(({ page }) => page.page_id.startsWith("card:"));
    assert.ok(card, "the card is a result for api");
    assert.ok(
      ranked.some(
        ({ page }) => page.url === card.page.url && page !== card.page,
      ),
      "its destination page is listed too",
    );
    const merged = dropDuplicateCards(ranked);
    assert.ok(!merged.includes(card));
    assert.equal(merged.length, ranked.length - 1);
    // Alone, the card is the only way to its page: it stays.
    assert.deepEqual(dropDuplicateCards([card]), [card]);
    const hosting = rankPages(index, "docker");
    assert.deepEqual(dropDuplicateCards(hosting), hosting);
  });

  test("words that never meet in one section find nothing", () => {
    const scattered = buildIndex([
      { id: "/p", page_id: "/p", type: "page", content: "Cálculo", url: "/p" },
      {
        id: "/p-1",
        page_id: "/p",
        type: "text",
        content: "A regra vale para tudo.",
        url: "/p",
      },
      {
        id: "/p-2",
        page_id: "/p",
        type: "text",
        content: "A decisão é do laboratório.",
        url: "/p",
      },
    ]);
    assert.deepEqual(rankPages(scattered, "regra decisão"), []);
    // Each word alone is in the page.
    assert.equal(rankPages(scattered, "regra").length, 1);
    // The docs do not answer a made-up topic.
    assert.deepEqual(rankPages(index, "teletransporte quântico"), []);
  });

  test("a card's keywords rank it and are never listed", () => {
    const [first] = rankPages(index, "docker compose");
    assert.equal(first?.page.content, "Hospedar o seu próprio");
    for (const query of ["docker compose", "backup do banco", "postgres"]) {
      for (const { blocks } of rankPages(index, query)) {
        assert.ok(
          blocks.every((block) => block.hidden !== true),
          query,
        );
      }
    }
    const hidden = index.blocks.filter(({ block }) => block.hidden);
    assert.ok(hidden.length > 0, "the hosting card has keywords");
    assert.ok(hidden.every(({ block }) => block.id.endsWith("-keywords")));
  });

  test("a result that leaves the docs says it goes to the repository", () => {
    const external = [...index.pages.values()].filter(
      ({ block }) => block.external === true,
    );
    assert.deepEqual(external.map(({ block }) => block.content).toSorted(), [
      "Entender a arquitetura",
      "Hospedar o seu próprio",
    ]);
    for (const { block } of external) {
      assert.deepEqual(block.breadcrumbs, ["Repositório (GitHub)"]);
    }
  });

  test("a word one section names once is listed", () => {
    const single = buildIndex([
      { id: "/p", page_id: "/p", type: "page", content: "Cálculo", url: "/p" },
      {
        id: "/p-0",
        page_id: "/p",
        type: "text",
        content: "Uma só menção de estatística no texto.",
        url: "/p",
      },
    ]);
    assert.deepEqual(
      rankPages(single, "estatística").map((ranked) => ranked.page.id),
      ["/p"],
    );
  });
});

describe("highlighting", () => {
  test("an accentless query marks the accented text", () => {
    const pattern = highlightPattern("servico");
    assert.ok(pattern);
    assert.deepEqual("Ordens de Serviço e serviços".match(pattern), [
      "Serviço",
      "serviços",
    ]);
  });

  test("the plural marks the singular and the reverse", () => {
    const pattern = highlightPattern("ordens de calibracao");
    assert.ok(pattern);
    assert.deepEqual("a ordem de calibração".match(pattern), [
      "ordem de calibração",
    ]);
  });

  test("a one-letter word of the phrase marks only as a whole word", () => {
    const pattern = highlightPattern("tipo a");
    assert.ok(pattern);
    assert.deepEqual("Tipo A e tipo avaliado".match(pattern), [
      "Tipo A",
      "tipo",
    ]);
  });

  test("an empty query has no pattern", () => {
    assert.equal(highlightPattern("  "), null);
  });
});

// The words are folded before they are stemmed.
const same = (a: string, b: string) =>
  assert.equal(stem(fold(a)), stem(fold(b)), `${a}/${b}`);

describe("what the reader means", () => {
  test("a verb and its noun are the same word", () => {
    same("emitir", "emissão");
    same("emitido", "emissões");
    same("verificar", "verificação");
    same("calibrar", "calibrações");
    same("cadastrar", "cadastro");
    same("login", "acesso");
    // "pública" and "íntegra" keep their own meaning.
    assert.notEqual(stem("publica"), stem("publicacao"));
  });

  test("an upper-case acronym is the words it stands for, the article is not", () => {
    assert.deepEqual(parseQuery("OS").words, ["ordem", "de", "servico"]);
    assert.deepEqual(parseQuery("os").words, ["ordem", "de", "servico"]);
    assert.deepEqual(parseQuery("NC aberta").words, [
      "nao",
      "conformidade",
      "aberta",
    ]);
    assert.deepEqual(parseQuery("os certificados").words, [
      "os",
      "certificados",
    ]);
  });

  test("who can do something asks for the permissions", () => {
    assert.deepEqual(parseQuery("quem pode aprovar").words, [
      "permissao",
      "aprovar",
    ]);
  });

  test("who can do something asks for the permissions, a role too", () => {
    assert.deepEqual(parseQuery("técnico pode cancelar").words, [
      "tecnico",
      "permissao",
      "cancelar",
    ]);
    assert.deepEqual(parseQuery("os operadores podem converter").words, [
      "os",
      "operadores",
      "permissao",
      "converter",
    ]);
    // A customer is not a role of the team: the portal page answers.
    assert.deepEqual(parseQuery("cliente pode").words, ["cliente", "pode"]);
    // "pode" without a role before it is a word.
    assert.deepEqual(parseQuery("o que pode").words, ["o", "que", "pode"]);
  });

  test("a hyphen after a lone e joins the word, the other hyphens split it", () => {
    assert.deepEqual(parseQuery("e-mail").words, ["email"]);
    assert.deepEqual(parseQuery("E-mails").words, ["emails"]);
    assert.deepEqual(parseQuery("pré-visualização").words, [
      "pre",
      "visualizacao",
    ]);
    // "e" as a conjunction before a word stays one.
    assert.deepEqual(parseQuery("ordem e serviço").words, [
      "ordem",
      "e",
      "servico",
    ]);
  });

  test("the product's name is one word, written any way", () => {
    for (const query of ["Calibra Fácil", "CalibraFácil", "calibra-facil"]) {
      assert.deepEqual(parseQuery(query).words, ["calibrafacil"], query);
    }
    const pattern = highlightPattern("calibrafacil");
    assert.ok(pattern);
    assert.deepEqual("o Calibra Fácil e o CalibraFácil".match(pattern), [
      "Calibra Fácil",
      "CalibraFácil",
    ]);
  });

  test("the product's name and the gauge are not the verb to calibrate", () => {
    assert.notEqual(stem("calibra"), stem("calibracao"));
    assert.notEqual(stem("calibre"), stem("calibracao"));
    same("calibrar", "calibração");
    same("calibrado", "calibrações");
  });

  test("a word the docs write another way matches both, and is not mended", () => {
    const [laudo] = parseQuery("laudo", index).tokens;
    assert.deepEqual(laudo?.alternatives?.words, ["certificado"]);
    assert.deepEqual(parseQuery("laudo", index).words, ["laudo"]);
    assert.deepEqual(parseQuery("key", index).words, ["key"]);
    const pattern = highlightPattern("laudo", index);
    assert.ok(pattern);
    assert.deepEqual("O laudo e o certificado".match(pattern), [
      "laudo",
      "certificado",
    ]);
    // The page that has the word itself still matches it.
    assert.equal(top("idempotency key", 1)[0], "Visão geral das integrações");
  });

  test("a typo is never mended to a stopword or to a short word", () => {
    // "mail" is one edit from "mais" (a stopword): it is "email" instead.
    assert.deepEqual(parseQuery("mail", index).words, ["email"]);
    // "laudo" is one edit from "lado": left as the word it is.
    assert.deepEqual(parseQuery("laudo", index).words, ["laudo"]);
    // Nor to a word of three letters: "nsao" stays what it was typed.
    assert.deepEqual(parseQuery("nsao", index).words, ["nsao"]);
  });

  test("a word the index lacks is mended to the commonest word one edit away", () => {
    assert.deepEqual(parseQuery("incertesa", index).words, ["incerteza"]);
    assert.deepEqual(parseQuery("certifcado", index).words, ["certificado"]);
    // Two letters swapped.
    assert.deepEqual(parseQuery("certificdao", index).words, ["certificado"]);
    assert.deepEqual(parseQuery("incertesa tipo a", index).words, [
      "incerteza",
      "tipo",
      "a",
    ]);
  });

  test("a word the index has, a word being typed and a far word are left alone", () => {
    assert.deepEqual(parseQuery("certificado", index).words, ["certificado"]);
    // The start of "rastreabilidade", not a typo of anything.
    assert.deepEqual(parseQuery("rastreabil", index).words, ["rastreabil"]);
    // Finished with a space, it is a word: no word of the index is one edit away.
    assert.deepEqual(parseQuery("zzzqqq ", index).words, ["zzzqqq"]);
    assert.deepEqual(parseQuery("abc", index).words, ["abc"]);
  });

  test("a mended query marks the word it found", () => {
    const pattern = highlightPattern("incertesa", index);
    assert.ok(pattern);
    assert.deepEqual("A incerteza expandida".match(pattern), ["incerteza"]);
  });

  test("a verb marks the noun in the results", () => {
    const pattern = highlightPattern("emitir certificado", index);
    assert.ok(pattern);
    assert.deepEqual("Emissão do certificado".match(pattern), [
      "Emissão",
      "certificado",
    ]);
  });

  test("the section a page sits in is a weak match, below a title", () => {
    const [first] = rankPages(index, "primeiros passos");
    assert.ok(first);
    assert.equal(first.page.breadcrumbs?.includes("Primeiros passos"), true);
    // Not as strong as a page named for the section.
    assert.ok(first.score < 5);
  });

  test("a block shows higher when its heading holds words it does not", () => {
    const section = buildIndex([
      { id: "/p", page_id: "/p", type: "page", content: "Cálculo", url: "/p" },
      {
        id: "/p-0",
        page_id: "/p",
        type: "heading",
        content: "Graus de liberdade",
        url: "/p#graus",
      },
      {
        id: "/p-1",
        page_id: "/p",
        type: "heading",
        content: "Outro assunto",
        url: "/p#outro",
      },
      {
        id: "/p-2",
        page_id: "/p",
        type: "text",
        content: "O valor efetivo vem de outra conta.",
        url: "/p#outro",
      },
      {
        id: "/p-3",
        page_id: "/p",
        type: "text",
        content: "O valor efetivo vem da fórmula.",
        url: "/p#graus",
      },
    ]);
    const [first] = rankPages(section, "graus efetivo");
    const texts = first?.blocks.filter((block) => block.type === "text");
    assert.deepEqual(
      texts?.map((block) => block.id),
      ["/p-3", "/p-2"],
    );
  });

  describe("the claims on the fixture", () => {
    for (const claim of CLAIMS) {
      test(claim.query, () => {
        checkClaim(index, claim);
      });
    }
  });

  describe("the claims on the built index (out/search-index.json)", () => {
    for (const claim of CLAIMS) {
      test(
        claim.query,
        {
          skip: REWRITE_IN_PROGRESS
            ? "docs rewrite in progress (docs/docs-rewrite-plan.md)"
            : builtIndex
              ? false
              : "build the docs first",
        },
        () => {
          if (builtIndex) checkClaim(builtIndex, claim);
        },
      );
    }
  });
});

describe("the exported index", () => {
  test("extractBlocks keeps the blocks of the array", () => {
    const blocks = extractBlocks([
      { id: "/-0", page_id: "/", type: "text", content: "x", url: "/" },
      { not: "a block" },
    ]);
    assert.equal(blocks.length, 1);
    assert.deepEqual(extractBlocks(undefined), []);
    assert.deepEqual(extractBlocks({ docs: null }), []);
  });

  test("the fixture holds every page of the built index", () => {
    if (!builtIndex) return;
    assert.deepEqual(
      [...index.pages.keys()].toSorted(),
      [...builtIndex.pages.keys()].toSorted(),
      "run pnpm search:fixture",
    );
  });
});
