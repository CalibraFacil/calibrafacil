import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, test } from "node:test";
import { loadSearchBlocks } from "../scripts/search-source.mjs";
import {
  buildIndex,
  dropDuplicateCards,
  extractBlocks,
  fold,
  highlightPattern,
  parseQuery,
  rankPages,
  stem,
  type Block,
  type RankedPage,
  type SearchIndex,
} from "./search-rank.ts";

const index = buildIndex(extractBlocks(loadSearchBlocks("pt-BR")));
const englishIndex = buildIndex(extractBlocks(loadSearchBlocks("en")));

function readBuilt(file: string): unknown {
  const url = new URL(file, import.meta.url);
  return existsSync(url) ? JSON.parse(readFileSync(url, "utf8")) : null;
}

function pageContents(blocks: unknown): Map<string, string> {
  const pages = new Map<string, Block[]>();
  for (const block of extractBlocks(blocks)) {
    pages.set(block.page_id, [...(pages.get(block.page_id) ?? []), block]);
  }
  return new Map([...pages].map(([id, group]) => [id, JSON.stringify(group)]));
}

function differingPages(source: unknown, built: unknown): string[] {
  const fromSource = pageContents(source);
  const fromBuild = pageContents(built);
  return [...new Set([...fromSource.keys(), ...fromBuild.keys()])]
    .filter((id) => fromSource.get(id) !== fromBuild.get(id))
    .toSorted();
}

const builtPortuguese = readBuilt("../out/search-index.json");
const builtEnglish = readBuilt("../out/en/search-index.json");

function titlesOf(on: SearchIndex, query: string, count = 3): string[] {
  return dropDuplicateCards(rankPages(on, query))
    .slice(0, count)
    .map((ranked) => ranked.page.content);
}

function top(query: string, count = 3): string[] {
  return titlesOf(index, query, count);
}

type Claim = {
  query: string;
  first?: string;
  firstMatches?: RegExp;
  among?: { within: number; titles: string[] };
  everyMatches?: { within: number; pattern: RegExp };
  empty?: true;
  todo?: string;
};

function claimName({ query, todo }: Claim): string {
  return todo ? `${query} (ranking gap: ${todo})` : query;
}

const SINGLE_WORDS: [string, string][] = [
  ["certificado", "Certificados de calibração"],
  ["padrões", "Padrões de referência"],
  ["padroes", "Padrões de referência"],
  ["incerteza", "Cálculos de incerteza"],
  ["webhook", "Webhooks"],
  ["capa", "Ações corretivas (CAPA)"],
  ["sso", "Entrar no sistema"],
  ["portal do cliente", "O portal visto pelo cliente"],
  ["rastreabilidade", "Rastreabilidade metrológica"],
  ["nao conformidade", "Não conformidades"],
  ["não conformidade", "Não conformidades"],
];

const CLAIMS: Claim[] = [
  ...SINGLE_WORDS.map(([query, first]): Claim => ({ query, first })),
  { query: "emitir certificado", first: "Emissão do certificado" },
  { query: "como emitir um certificado", first: "Emissão do certificado" },
  { query: "verificar certificado", first: "Verificação pública" },
  { query: "cadastrar instrumento", first: "Instrumentos" },
  {
    query: "calibrar instrumento",
    among: { within: 4, titles: ["Calibrações"] },
    everyMatches: { within: 3, pattern: /calibra|instrumento/i },
  },
  {
    query: "aprovar calibração",
    among: { within: 3, titles: ["Revisão e aprovação"] },
  },
  {
    query: "aprovar calibração",
    first: "Revisão e aprovação",
    todo: "the API page's heading 'Aprovar calibrações por chave' outranks the page about approving",
  },
  {
    query: "quem pode aprovar",
    among: {
      within: 2,
      titles: ["Papéis e permissões", "Revisão e aprovação"],
    },
  },
  { query: "login", first: "Entrar no sistema" },
  {
    query: "primeiros passos",
    among: { within: 3, titles: ["Entrar no sistema", "Meu trabalho"] },
  },
  { query: "OS", first: "Ordens de serviço" },
  { query: "NC", first: "Não conformidades" },
  { query: "k=2", first: "Cálculos de incerteza" },
  { query: "k = 2", first: "Cálculos de incerteza" },
  { query: "k=2,58", first: "Cálculos de incerteza" },
  { query: "fator k", first: "Cálculos de incerteza" },
  { query: "admin", among: { within: 3, titles: ["Papéis e permissões"] } },
  { query: "owner", among: { within: 3, titles: ["Papéis e permissões"] } },
  { query: "incertesa", first: "Cálculos de incerteza" },
  { query: "certifcado", firstMatches: /certificado/i },
  { query: "certficado", firstMatches: /certificado/i },
  { query: "calibrcao", firstMatches: /calibra/i },
  { query: "welch satterthwaite", first: "Cálculos de incerteza" },
  { query: "regra de decisão", first: "Critérios de aceitação e incerteza" },
  { query: "regra de decisao", first: "Critérios de aceitação e incerteza" },
  { query: "banda de guarda", first: "Critérios de aceitação e incerteza" },
  { query: "aceitação simples", first: "Critérios de aceitação e incerteza" },
  { query: "ILAC-G8", first: "Critérios de aceitação e incerteza" },
  { query: "ilac g8", first: "Critérios de aceitação e incerteza" },
  { query: "desktop offline", first: "Aplicativo desktop e modo offline" },
  { query: "modo offline", first: "Aplicativo desktop e modo offline" },
  { query: "aplicativo desktop", first: "Aplicativo desktop e modo offline" },
  {
    query: "2fa",
    empty: true,
    todo: "lists 'Cálculos de incerteza': 'dois algarismos' and 'fator k' share a section",
  },
  {
    query: "dois fatores",
    empty: true,
    todo: "lists 'Cálculos de incerteza': 'dois algarismos' and 'fator k' share a section",
  },
  {
    query: "importar certificado",
    empty: true,
    todo: "the built index lists 'Critérios de aceitação e incerteza' for the word 'certificado' alone",
  },
  {
    query: "docker",
    among: {
      within: 2,
      titles: ["Início rápido com Docker", "Implantação sem Docker Compose"],
    },
  },
  {
    query: "docker compose",
    among: {
      within: 3,
      titles: ["Início rápido com Docker", "Implantação sem Docker Compose"],
    },
  },
  { query: "instalar", first: "Início rápido com Docker" },
  { query: "backup", first: "Backups e restauração" },
  { query: "backups", first: "Backups e restauração" },
  { query: "backup postgres", first: "Backups e restauração" },
  { query: "backup do banco", first: "Backups e restauração" },
  { query: "restaurar backup", first: "Backups e restauração" },
  { query: "hospedar", first: "Hospedar o seu próprio" },
  { query: "deployment", first: "Hospedar o seu próprio" },
  { query: "hospedar o seu próprio", first: "Hospedar o seu próprio" },
  { query: "self-hosted", first: "Hospedar o seu próprio" },
  { query: "self hosted", first: "Hospedar o seu próprio" },
  { query: "rodar em servidor", first: "Hospedar o seu próprio" },
  {
    query: "hospedagem própria",
    among: { within: 2, titles: ["Implantação sem Docker Compose"] },
  },
  {
    query: "postgres",
    among: {
      within: 3,
      titles: ["Banco de dados e papéis", "Backups e restauração"],
    },
  },
  {
    query: "github",
    among: {
      within: 3,
      titles: ["Como contribuir", "Ambiente de desenvolvimento"],
    },
  },
  { query: "atualizar", first: "Atualizações e migrações" },
  { query: "migrações", first: "Atualizações e migrações" },
  { query: "variáveis de ambiente", first: "Referência de configuração" },
  { query: "logs", first: "Logs, saúde e métricas" },
  { query: "métricas", first: "Logs, saúde e métricas" },
  { query: "segurança", first: "Modelo de segurança" },
  { query: "arquitetura", first: "Arquitetura" },
  { query: "rls", first: "Isolamento por laboratório (RLS)" },
  { query: "isolamento", first: "Isolamento por laboratório (RLS)" },
  { query: "máquina de estado", first: "Máquinas de estado" },
  {
    query: "motor matemático",
    first: "Motor matemático: o módulo, a fixação e as versões",
  },
  {
    query: "ambiente de desenvolvimento",
    first: "Ambiente de desenvolvimento",
  },
  { query: "contribuir", first: "Como contribuir" },
  { query: "traduzir", first: "Tradução" },
  { query: "tradução", first: "Tradução" },
  { query: "integrar por api", first: "Integrar por API" },
  { query: "usar no laboratório", first: "Usar no laboratório" },
  { query: "meu trabalho", first: "Meu trabalho" },
  { query: "paleta de comandos", first: "Paleta de comandos e atalhos" },
  { query: "atalhos", first: "Paleta de comandos e atalhos" },
  { query: "ctrl k", first: "Paleta de comandos e atalhos" },
  {
    query: "idioma",
    among: {
      within: 2,
      titles: ["Idioma e preferências", "Idioma do certificado"],
    },
  },
  { query: "idioma do certificado", first: "Idioma do certificado" },
  {
    query: "certificado em inglês",
    among: { within: 2, titles: ["Idioma do certificado"] },
  },
  { query: "trocar idioma", first: "Idioma e preferências" },
  { query: "novidades", first: "Novidades" },
  { query: "o que mudou", first: "Novidades" },
  { query: "esqueci a senha", first: "Entrar no sistema" },
  { query: "passkey", first: "Entrar no sistema" },
  { query: "glossário", first: "Glossário" },
  { query: "snapshot", first: "Snapshots e imutabilidade" },
  { query: "visita", first: "Visitas" },
  { query: "visita no local", first: "Visitas" },
  { query: "reagendar visita", first: "Visitas" },
  { query: "triagem", first: "Entrada e triagem" },
  { query: "cmc", first: "Escopo da acreditação (CMC)" },
  { query: "escopo acreditado", first: "Escopo da acreditação (CMC)" },
  { query: "carta de controle", first: "Cartas de controle (CEP)" },
  { query: "cep", first: "Cartas de controle (CEP)" },
  { query: "conta azul", first: "Conta Azul" },
  { query: "numeração", first: "Layout e numeração" },
  { query: "retificar certificado", first: "Retificação" },
  { query: "assinar certificado", first: "Assinatura digital" },
  { query: "liberar certificado", first: "Liberação e envio ao cliente" },
  {
    query: "enviar certificado",
    among: { within: 3, titles: ["Liberação e envio ao cliente"] },
    todo: "'enviar' is not the same word as 'envio' (the page is 'Liberação e envio ao cliente')",
  },
  {
    query: "exportar",
    among: {
      within: 5,
      titles: [
        "Conta Azul",
        "Envio da fatura eletrônica e contabilidade",
        "Papéis e permissões",
      ],
    },
  },
  {
    query: "exportação",
    among: {
      within: 5,
      titles: [
        "Conta Azul",
        "Envio da fatura eletrônica e contabilidade",
        "Papéis e permissões",
      ],
    },
  },
  {
    query: "excluir conta",
    among: {
      within: 7,
      titles: ["Papéis e permissões", "Organização e membros"],
    },
  },
  {
    query: "excluir a conta",
    among: {
      within: 7,
      titles: ["Papéis e permissões", "Organização e membros"],
    },
  },
  { query: "ensaio de proficiência", first: "Ensaios de proficiência" },
  {
    query: "teste de proficiência",
    first: "Ensaios de proficiência",
    todo: "'teste' does not stand for 'ensaio' (only the other way round): it lists 'Pessoal e competências'",
  },
  {
    query: "e-mail",
    among: { within: 4, titles: ["Notificações", "Organização e membros"] },
  },
  {
    query: "email",
    among: { within: 4, titles: ["Notificações", "Organização e membros"] },
  },
  { query: "nfse", first: "NFS-e" },
  { query: "NFS-e", first: "NFS-e" },
  { query: "nfs e", first: "NFS-e" },
  { query: "nfs", first: "NFS-e" },
  { query: "nota fiscal de serviço", first: "NFS-e" },
  { query: "emitir nfse", first: "NFS-e" },
  {
    query: "guia fiscal",
    first: "NFS-e: guia fiscal para laboratórios de calibração",
  },
  { query: "laudo", first: "Certificados de calibração" },
  { query: "laudos", first: "Certificados de calibração" },
  { query: "calibra fácil", first: "Bem-vindo ao CalibraFácil" },
  { query: "calibrafacil", first: "Bem-vindo ao CalibraFácil" },
  { query: "calibra-facil", first: "Bem-vindo ao CalibraFácil" },
  { query: "calibra", everyMatches: { within: 3, pattern: /calibra/i } },
  { query: "chave", first: "Autenticação da API" },
  { query: "key", first: "Autenticação da API" },
  { query: "api key", first: "Autenticação da API" },
  { query: "chave de api", first: "Autenticação da API" },
  { query: "técnico pode cancelar", first: "Papéis e permissões" },
  { query: "técnicos podem cancelar", first: "Papéis e permissões" },
  { query: "operador pode converter", first: "Papéis e permissões" },
  { query: "administrador pode aprovar", first: "Papéis e permissões" },
  { query: "admin pode aprovar", first: "Papéis e permissões" },
  { query: "owner pode", first: "Papéis e permissões" },
  { query: "proprietário pode", first: "Papéis e permissões" },
];

const ENGLISH_CLAIMS: Claim[] = [
  {
    query: "certificate",
    among: {
      within: 2,
      titles: ["Issuing a certificate", "Certificate language"],
    },
  },
  { query: "certificate language", first: "Certificate language" },
  { query: "uncertainty", first: "Uncertainty calculations" },
  { query: "what's new", first: "What's new" },
  { query: "coverage factor", first: "Uncertainty calculations" },
  { query: "service order", first: "Service orders" },
  { query: "nonconformity", first: "Nonconformities" },
  {
    query: "docker",
    among: { within: 2, titles: ["Quick start with Docker"] },
  },
  { query: "backup", first: "Backups and restore" },
  { query: "self-hosted", first: "Host your own" },
  { query: "upgrade", first: "Upgrades and migrations" },
  { query: "configuration", first: "Configuration reference" },
  { query: "architecture", first: "Architecture" },
  { query: "translating", first: "Translating" },
  { query: "command palette", first: "Command palette and shortcuts" },
  { query: "my work", first: "My work" },
  { query: "language", first: "Language and preferences" },
  { query: "sign in", first: "Signing in" },
  { query: "decision rule", first: "Acceptance criteria and uncertainty" },
  { query: "api key", first: "API authentication" },
  { query: "proficiency test", first: "Proficiency tests" },
  { query: "offline", first: "Desktop app and offline mode" },
  {
    query: "login",
    first: "Signing in",
    todo: "'login' is the sign-in page only in pt-BR ('acesso'); here it lists 'Database and roles'",
  },
  {
    query: "who can approve",
    among: {
      within: 2,
      titles: ["Roles and permissions", "Review and approval"],
    },
    todo: "'quem pode' is a pt-BR phrase: it lists 'Personnel and competence'",
  },
  {
    query: "k=2",
    first: "Uncertainty calculations",
    todo: "'k=2' is the coverage factor only in pt-BR: it lists 'Glossary'",
  },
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
    assert.ok(!parseQuery("fator k").words.includes("abrangencia"));
  });

  test("a role named alone asks for the permissions, a role with a verb keeps its words", () => {
    for (const query of ["admin", "Administrador", "owner", "proprietário"]) {
      assert.ok(parseQuery(query).words.includes("permissao"), query);
    }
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

  test("ordens de calibração → the page that tells calibrations from service orders, then the calibrations", () => {
    const titles = top("ordens de calibração", 3);
    assert.equal(titles[0], "Calibração e ordem de serviço");
    assert.ok(titles.includes("Calibrações"), titles.join(", "));
  });

  test("incerteza tipo a → the pages on the Type A evaluation", () => {
    const titles = top("incerteza tipo a", 2);
    for (const title of [
      "Cálculos de incerteza",
      "Critérios de aceitação e incerteza",
    ]) {
      assert.ok(titles.includes(title), titles.join(", "));
    }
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
    assert.equal(titles[0], "Assinatura digital");
  });

  test("the word being typed matches by prefix, a finished one does not", () => {
    assert.equal(top("rastreabil", 1)[0], "Rastreabilidade metrológica");
    assert.equal(rankPages(index, "rastreabil ").length, 0);
  });

  test("an empty or nonsense query finds nothing", () => {
    assert.deepEqual(rankPages(index, "   "), []);
    assert.deepEqual(rankPages(index, "zzzqqq"), []);
  });

  test("a page returns its best blocks", () => {
    const [first] = rankPages(index, "fator de abrangência");
    assert.ok(first);
    assert.equal(first.page.content, "Cálculos de incerteza");
    assert.equal(
      first.blocks[0]?.content.startsWith("Fator de abrangência"),
      true,
    );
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

  test("a word only a landing card names lists the card, not the landing page", () => {
    for (const query of ["hospedar", "self-hosted", "deployment"]) {
      const [first, ...rest] = dropDuplicateCards(rankPages(index, query));
      assert.equal(first?.page.content, "Hospedar o seu próprio", query);
      assert.ok(first?.page.page_id.startsWith("card:"), query);
      assert.equal(first?.page.url, "/auto-hospedagem/inicio-rapido", query);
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
    assert.deepEqual(dropDuplicateCards([card]), [card]);
    const external: RankedPage = {
      page: {
        id: "card:https://example.org/guide",
        page_id: "card:https://example.org/guide",
        type: "page",
        content: "Guia",
        url: "https://example.org/guide",
        external: true,
      },
      blocks: [],
      score: 1,
    };
    const sibling: RankedPage = {
      page: {
        id: "/p",
        page_id: "/p",
        type: "page",
        content: "Página",
        url: "https://example.org/guide",
      },
      blocks: [],
      score: 1,
    };
    assert.deepEqual(dropDuplicateCards([external, sibling]), [
      external,
      sibling,
    ]);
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
    assert.equal(rankPages(scattered, "regra").length, 1);
    assert.deepEqual(rankPages(index, "teletransporte quântico"), []);
  });

  test("a card's keywords rank it and are never listed", () => {
    const [first] = rankPages(index, "self-hosted");
    assert.equal(first?.page.content, "Hospedar o seu próprio");
    for (const query of ["self-hosted", "rodar em servidor", "docker"]) {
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

  test("every landing card leads to a page of the docs", () => {
    const pages = [...index.pages.values()].map(({ block }) => block);
    const cards = pages.filter(({ page_id }) => page_id.startsWith("card:"));
    assert.deepEqual(cards.map(({ content }) => content).toSorted(), [
      "Entender a arquitetura",
      "Hospedar o seu próprio",
      "Integrar por API",
      "Usar no laboratório",
    ]);
    for (const card of cards) {
      assert.notEqual(card.external, true, card.content);
      assert.ok(
        pages.some(
          (page) => !page.page_id.startsWith("card:") && page.url === card.url,
        ),
        `${card.content} → ${card.url}`,
      );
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
    assert.deepEqual(parseQuery("cliente pode").words, ["cliente", "pode"]);
    assert.deepEqual(parseQuery("o que pode").words, ["o", "que", "pode"]);
  });

  test("a hyphen after a lone e joins the word, the other hyphens split it", () => {
    assert.deepEqual(parseQuery("e-mail").words, ["email"]);
    assert.deepEqual(parseQuery("E-mails").words, ["emails"]);
    assert.deepEqual(parseQuery("NFS-e").words, ["nfse"]);
    assert.deepEqual(parseQuery("nfs e").words, ["nfse"]);
    assert.deepEqual(parseQuery("a NF-e das peças").words, [
      "a",
      "nfe",
      "das",
      "pecas",
    ]);
    assert.deepEqual(parseQuery("pré-visualização").words, [
      "pre",
      "visualizacao",
    ]);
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
    const titles = top("idempotency key", 3);
    assert.ok(titles.includes("Conceitos da API"), titles.join(", "));
    assert.ok(titles.includes("Mudanças da API"), titles.join(", "));
  });

  test("a typo is never mended to a stopword or to a short word", () => {
    assert.deepEqual(parseQuery("sobree", index).words, ["sobree"]);
    assert.deepEqual(parseQuery("laudo", index).words, ["laudo"]);
    assert.deepEqual(parseQuery("nsao", index).words, ["nsao"]);
  });

  test("a word the index lacks is mended to the commonest word one edit away", () => {
    assert.deepEqual(parseQuery("incertesa", index).words, ["incerteza"]);
    assert.deepEqual(parseQuery("certifcado", index).words, ["certificado"]);
    assert.deepEqual(parseQuery("certificdao", index).words, ["certificado"]);
    assert.deepEqual(parseQuery("incertesa tipo a", index).words, [
      "incerteza",
      "tipo",
      "a",
    ]);
  });

  test("a word the index has, a word being typed and a far word are left alone", () => {
    assert.deepEqual(parseQuery("certificado", index).words, ["certificado"]);
    assert.deepEqual(parseQuery("rastreabil", index).words, ["rastreabil"]);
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

  describe("the claims on the index built from the sources", () => {
    for (const claim of CLAIMS) {
      test(claimName(claim), { todo: claim.todo }, () => {
        checkClaim(index, claim);
      });
    }
  });

  describe("the claims on the English index built from the sources", () => {
    for (const claim of ENGLISH_CLAIMS) {
      test(claimName(claim), { todo: claim.todo }, () => {
        checkClaim(englishIndex, claim);
      });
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

  test(
    "the index built from the sources is the one the build exports",
    {
      skip: builtPortuguese && builtEnglish ? false : "no out/: build the docs",
    },
    () => {
      assert.deepEqual(
        differingPages(loadSearchBlocks("pt-BR"), builtPortuguese),
        [],
      );
      assert.deepEqual(
        differingPages(loadSearchBlocks("en"), builtEnglish),
        [],
      );
    },
  );
});
