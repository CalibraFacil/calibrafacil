// Ranking for the docs search, kept free of imports so it is unit-tested
// directly (lib/search-rank.test.ts) and bundled as plain code.
//
// The search index (app/search-index.json/route.ts) holds one block per part of a
// page: the title (`type: "page"`), the headings and the text blocks, the
// description being the first text block. A page is ranked by how much of the
// query it covers and where: the title counts most, then the description,
// then headings, then the sections the page sits in, then the body.
//
// The query is reduced to its meaningful words first. Accents and case are
// folded, a light pt-BR stem makes the singular and the plural the same word
// (ordem/ordens, serviço/serviços, calibração/calibrações, padrão/padrões),
// and stopwords and one-letter words (de, do, a) do not score, so "ordem de
// serviço" is not "any page with a de". They still count for the phrase: a
// title or heading holding the words in the same order ("incerteza tipo A")
// gets a strong bonus, and a page covering only some of the words is pushed
// below one covering all of them.
//
// Readers search by what they want to do ("emitir certificado"), the pages are
// named for the thing ("Emissão do certificado"): a verb and its noun are the
// same word (CONCEPTS). An acronym is the words it stands for ("OS", "NC"), a
// word the index does not have is retried as the nearest word it does have
// (one edit: "incertesa", "certifcado"), and the section a page sits in
// ("Primeiros passos") counts as a weak match of the page.
//
// A page is listed only when it answers the query: a page whose score is a
// small share of the best one, or below a floor, is left out, and so is a
// page whose words are scattered over sections that never hold them together
// ("regra de decisão" is not a page that has "regra" in one section and
// "decisão" in another). A query nothing answers finds nothing.

export type Block = {
  id: string;
  page_id: string;
  type: "page" | "heading" | "text";
  content: string;
  breadcrumbs?: string[];
  url: string;
  /** The url leaves the docs (a landing card to the repository): it opens in a new tab. */
  external?: true;
  /** Words the page is searched by (a landing card's keywords): they rank it and are never listed. */
  hidden?: true;
};

/** A landing card (lib/landing-cards.ts) is listed as a page of its own, under a `card:` id. */
function isCardPage(block: Block): boolean {
  return block.page_id.startsWith("card:");
}

export type RankedPage = {
  page: Block;
  /** The best matching headings and text blocks of the page, best first. */
  blocks: Block[];
  score: number;
};

/** A block with its words precomputed, once per index. */
type IndexedBlock = {
  block: Block;
  /** Folded words, in order. */
  words: string[];
  /** The stems of `words`, in order. */
  stems: string[];
  stemSet: Set<string>;
  /** A breadcrumb of the page (its section), indexed as a block of its own. */
  crumb?: true;
  /** The heading a text block sits under. */
  section?: IndexedBlock;
};

export type SearchIndex = {
  blocks: IndexedBlock[];
  pages: Map<string, IndexedBlock>;
  /** Every stem of the index, with its commonest spelling and its block count. */
  vocabulary: Map<string, { word: string; count: number }>;
  /** The distinct folded words of the index (the prefix of a word being typed). */
  words: string[];
};

const MAX_PAGES = 10;
const MAX_BLOCKS_PER_PAGE = 4;

// Weight of a match by the block it is in.
const TITLE_WEIGHT = 5;
const DESCRIPTION_WEIGHT = 2.5;
const HEADING_WEIGHT = 2;
// The section a page sits in ("Primeiros passos"), between a heading and text.
const BREADCRUMB_WEIGHT = 1.5;
const TEXT_WEIGHT = 1;
// A heading and a title stand for a related concept at this share of the
// match: "Graus de liberdade efetivos" is the Welch-Satterthwaite section.
const RELATED_QUALITY = 0.8;
// A text block is shown higher when the heading it sits under matches words
// the block itself does not hold: it inherits this share of the heading's weight.
const SECTION_SHARE = 0.5;
// The landing page links to every section and so mentions everything.
const LANDING_FACTOR = 0.15;
// A page whose words of a multi-word query never meet in one section (the
// title, the description and the intro count as one) keeps this share of its score.
const SCATTER_FACTOR = 0.35;
// A page is listed when its score is at least this share of the best page's
// and at least the floor: a word that only the landing page's index of
// sections mentions ("docker") scores below it, a word the body names once
// does not.
const RELATIVE_FLOOR = 0.18;
const ABSOLUTE_FLOOR = 0.5;
// A word standing in for another one ("laudo" for "certificado") matches at
// this share of the word itself.
const ALTERNATIVE_QUALITY = 0.9;
// The shortest word a typo is mended to: a shorter one is another word.
const MIN_MENDED_LENGTH = 5;
// A word that only starts the document's word (the last word being typed)
// counts for less than the word itself.
const PREFIX_QUALITY = 0.55;
// A title that starts with the query ("Certificados de calibração" for
// "certificado") is the page the reader named, ahead of one that only has the
// word further in ("Aprovação e certificado").
const TITLE_START_FACTOR = 1.25;
const TITLE_SHARE_FACTOR = 0.4;
// Further matches of a word in the same page only break ties.
const EXTRA_MATCH_FACTOR = 0.05;
const EXTRA_MATCH_CAP = 20;

// Multipliers for the best way the query as a whole shows up in the page.
const PHRASE_IN_TITLE = 3;
const ALL_IN_TITLE = 2;
const PHRASE_IN_HEADING = 2.2;
const ALL_IN_HEADING = 1.6;
const PHRASE_IN_DESCRIPTION = 1.5;
const PHRASE_IN_TEXT = 1.3;
const PHRASE_IN_CRUMB = 1.6;
const ALL_IN_CRUMB = 1.2;

// Words that carry no meaning of their own in a query. "não" stays out of the
// list: "não conformidade" names a page.
const STOPWORDS = new Set(
  (
    "a o as os um uma uns umas de da do das dos em no na nos nas por para pra " +
    "com sem e ou que se ao aos pelo pela pelos pelas como sobre entre ate ser " +
    "sao ja ha mais menos vs seu sua seus suas este esta isso isto quem pode podem"
  ).split(" "),
);

/** Lower case without accents, as the words are compared. */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

/**
 * "e-mail" is one word, "email": a hyphen after a lone "e" joins. The other
 * hyphenated words ("pré-visualização", "t-Student") are two words in the
 * index and in the query alike.
 */
function joinEHyphen(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])e-(?=\p{L})/giu, "e");
}

/** The product's name, "Calibra Fácil" or "CalibraFácil", as one word. */
const PRODUCT = "calibrafacil";

function mergeProduct(words: string[]): string[] {
  const merged: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    if (word === undefined) continue;
    if (word === "calibra" && words[i + 1] === "facil") {
      merged.push(PRODUCT);
      i++;
    } else {
      merged.push(word);
    }
  }
  return merged;
}

/** The folded words of a text. */
function tokenize(text: string): string[] {
  return mergeProduct(
    joinEHyphen(fold(text))
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
}

/**
 * A light pt-BR stem: it only has to give the singular and the plural of a
 * word the same value (it is applied to both sides), not to be a real root.
 */
function lightStem(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith("oes") || word.endsWith("aes")) {
    return `${word.slice(0, -3)}ao`;
  }
  if (word.endsWith("ens")) return `${word.slice(0, -3)}em`;
  if (word.endsWith("res") || word.endsWith("zes")) return word.slice(0, -2);
  if (word.endsWith("ais")) return `${word.slice(0, -3)}al`;
  if (word.endsWith("eis")) return `${word.slice(0, -3)}el`;
  if (word.endsWith("ois")) return `${word.slice(0, -3)}ol`;
  if (word.endsWith("s")) return word.slice(0, -1);
  return word;
}

// What a reader does and what the page calls it: the noun, and the verb forms
// that mean it. Only pairs with no other reading in these docs (publicar and
// integrar are left out: "pública" and "íntegra" are words of their own).
const CONCEPTS: { noun: string; forms: string[]; roots?: string[] }[] = [
  {
    noun: "emissao",
    forms: ["emitir", "emite", "emita", "emitido", "emitida", "emitindo"],
  },
  {
    noun: "verificacao",
    forms: [
      "verificar",
      "verifica",
      "verifique",
      "verificado",
      "verificada",
      "verificando",
    ],
  },
  {
    noun: "cadastro",
    forms: [
      "cadastrar",
      "cadastra",
      "cadastre",
      "cadastrado",
      "cadastrada",
      "cadastrando",
    ],
  },
  {
    noun: "calibracao",
    // "calibra" is the product's name (Calibra Fácil) and "calibre" a gauge:
    // neither is the verb here.
    forms: ["calibrar", "calibrado", "calibrada", "calibrando"],
  },
  {
    noun: "aprovacao",
    forms: ["aprovar", "aprova", "aprove", "aprovado", "aprovada", "aprovando"],
  },
  {
    noun: "rejeicao",
    forms: [
      "rejeitar",
      "rejeita",
      "rejeite",
      "rejeitado",
      "rejeitada",
      "rejeitando",
    ],
  },
  {
    noun: "retificacao",
    forms: [
      "retificar",
      "retifica",
      "retifique",
      "retificado",
      "retificada",
      "retificando",
    ],
  },
  {
    noun: "assinatura",
    forms: ["assinar", "assina", "assine", "assinado", "assinada", "assinando"],
  },
  {
    noun: "execucao",
    forms: [
      "executar",
      "executa",
      "execute",
      "executado",
      "executada",
      "executando",
    ],
  },
  {
    noun: "configuracao",
    forms: [
      "configurar",
      "configura",
      "configure",
      "configurado",
      "configurada",
      "configurando",
    ],
  },
  {
    noun: "renovacao",
    forms: ["renovar", "renova", "renove", "renovado", "renovada", "renovando"],
  },
  {
    noun: "cancelamento",
    forms: [
      "cancelar",
      "cancela",
      "cancele",
      "cancelado",
      "cancelada",
      "cancelando",
    ],
  },
  {
    noun: "notificacao",
    forms: [
      "notificar",
      "notifica",
      "notifique",
      "notificado",
      "notificada",
      "notificando",
    ],
  },
  { noun: "medicao", forms: ["medir", "mede", "meca", "medido", "medindo"] },
  // Data in and out of the lab: "exportar dados" is the "Exportação de dados"
  // of the danger zone, "excluir conta" its "exclusão da conta". The roots are
  // spelled out where the verb's own would mark other words ("importante",
  // "exclusivo").
  {
    noun: "exportacao",
    forms: [
      "exportar",
      "exporta",
      "exporte",
      "exportado",
      "exportada",
      "exportando",
    ],
  },
  {
    noun: "importacao",
    forms: ["importar", "importado", "importada", "importando"],
    roots: ["importac", "importar", "importad"],
  },
  {
    noun: "exclusao",
    forms: ["excluir", "exclui", "exclua", "excluido", "excluida", "excluindo"],
    roots: ["exclusa", "exclusoe", "exclui", "exclua", "excluid"],
  },
  // Signing in: the page is "Acesso, SSO e API".
  {
    noun: "acesso",
    forms: [
      "acessar",
      "acessa",
      "acesse",
      "acessado",
      "login",
      "logar",
      "logon",
      "entrar",
    ],
  },
];

/** The stem of every word of a concept, and the roots that mark it in a text. */
const CANONICAL = new Map<string, string>();
const CONCEPT_ROOTS = new Map<string, string[]>();
for (const { noun, forms, roots: spelledRoots } of CONCEPTS) {
  const key = lightStem(noun);
  CANONICAL.set(key, key);
  const roots = new Set<string>([key.endsWith("ao") ? key.slice(0, -2) : key]);
  for (const form of forms) {
    CANONICAL.set(lightStem(form), key);
    // "emitir" and "emite" share "emit"; the root of a conjugation is the
    // infinitive without its ending.
    if (form.endsWith("ar") || form.endsWith("ir"))
      roots.add(form.slice(0, -2));
  }
  CONCEPT_ROOTS.set(key, spelledRoots ?? [...roots]);
}

/** The stem of a word, with the verbs of a concept joined to its noun. */
export function stem(word: string): string {
  const light = lightStem(word);
  return CANONICAL.get(light) ?? light;
}

// The words an acronym stands for. An upper-case "OS" is the acronym, a
// lower-case "os" inside a sentence is the article.
const ACRONYMS = new Map<string, string[]>([
  ["os", ["ordem", "de", "servico"]],
  ["nc", ["nao", "conformidade"]],
]);

// A word that is always the words it stands for, in any case and anywhere in
// the query: "2FA" is the "autenticação de dois fatores" of the security tab.
const EXPANSIONS = new Map<string, string[]>([["2fa", ["dois", "fatores"]]]);

// Words that, with the one before them, name a page: "quem pode aprovar" asks
// for the permissions.
const PAGE_PHRASES: { words: string[]; replacement: string }[] = [
  { words: ["quem", "pode"], replacement: "permissao" },
  { words: ["quem", "podem"], replacement: "permissao" },
];

// The roles of the lab's team: "técnico pode cancelar" asks for the permissions.
const ROLE_WORDS = new Set([
  "tecnico",
  "tecnicos",
  "operador",
  "operadores",
  "membro",
  "membros",
  "administrador",
  "administradores",
  "admin",
  "proprietario",
  "proprietarios",
  "owner",
  "owners",
  "dono",
]);
const CAN_WORDS = new Set(["pode", "podem"]);

// A role named alone ("admin") asks what that role is and can do: the
// permissions. "Técnico" is left out, it is also the people of the competence
// records, and "membro"/"dono" are words of other pages.
const ROLE_ALONE = new Set([
  "admin",
  "administrador",
  "administradores",
  "proprietario",
  "proprietarios",
  "owner",
  "owners",
  "operador",
  "operadores",
]);

// A word the docs write another way, by its stem: "laudo" is what a reader
// calls the certificate, "key" is the "chave" of an API key. The page that has
// the word itself ("idempotency-key") still matches it.
const ALTERNATIVES = new Map<string, string[]>([
  ["laudo", ["certificado"]],
  ["key", ["chave"]],
  // The roles by their English or short names: the permissions page has them
  // as "Administrador" and "Proprietário".
  ["admin", ["administrador"]],
  ["owner", ["proprietario"]],
  // The competence record lists the "teste de proficiência".
  ["ensaio", ["teste"]],
  // Hosting the product: the guide is DEPLOYMENT.md, in the repository.
  ["deployment", ["hospedar", "hospedagem"]],
  ["instalar", ["hospedar"]],
  ["github", ["repositorio"]],
]);

// A page about a concept the query names by another word: the Welch-
// Satterthwaite formula is the section on the effective degrees of freedom.
// Its words must all be in a title or a heading.
const RELATED = new Map<string, string[]>([
  ["welch", ["grau", "liberdade", "efetivo"]],
  ["satterthwaite", ["grau", "liberdade", "efetivo"]],
]);

function isBlock(value: unknown): value is Block {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "page_id" in value &&
    typeof value.page_id === "string" &&
    "content" in value &&
    typeof value.content === "string" &&
    "url" in value &&
    typeof value.url === "string" &&
    "type" in value &&
    (value.type === "page" || value.type === "heading" || value.type === "text")
  );
}

/**
 * The blocks of the search index (the JSON of /search-index.json, built by
 * lib/search-blocks.ts): one array, a block per entry.
 */
export function extractBlocks(data: unknown): Block[] {
  return Array.isArray(data) ? data.filter(isBlock) : [];
}

function indexBlock(block: Block, crumb?: true): IndexedBlock {
  const words = tokenize(block.content);
  const stems = words.map(stem);
  return {
    block,
    words,
    stems,
    stemSet: new Set(stems),
    ...(crumb && { crumb }),
  };
}

export function buildIndex(blocks: Block[]): SearchIndex {
  const indexed = blocks.map((block) => indexBlock(block));
  const pages = new Map<string, IndexedBlock>();
  const headings = new Map<string, IndexedBlock>();
  for (const item of indexed) {
    if (item.block.type === "page") pages.set(item.block.page_id, item);
    if (item.block.type === "heading") headings.set(item.block.url, item);
  }
  // A text block's url is its heading's (`page#anchor`).
  for (const item of indexed) {
    if (item.block.type === "text" && item.block.url.includes("#")) {
      item.section = headings.get(item.block.url);
    }
  }
  // The sections a page sits in (its breadcrumbs, but the root), searchable
  // as blocks of their own that never show as a result.
  for (const page of pages.values()) {
    (page.block.breadcrumbs ?? []).slice(1).forEach((crumb, i) => {
      indexed.push(
        indexBlock(
          {
            id: `${page.block.page_id}#section-${i}`,
            page_id: page.block.page_id,
            type: "heading",
            content: crumb,
            url: page.block.url,
          },
          true,
        ),
      );
    });
  }

  const spellings = new Map<string, Map<string, number>>();
  const vocabulary = new Map<string, { word: string; count: number }>();
  const words = new Set<string>();
  for (const item of indexed) {
    item.words.forEach((word, i) => {
      words.add(word);
      const root = item.stems[i];
      if (root === undefined) return;
      const forms = spellings.get(root) ?? new Map<string, number>();
      forms.set(word, (forms.get(word) ?? 0) + 1);
      spellings.set(root, forms);
    });
    for (const root of item.stemSet) {
      const entry = vocabulary.get(root);
      if (entry) entry.count++;
      else vocabulary.set(root, { word: root, count: 1 });
    }
  }
  // The word a stem is written as most often.
  for (const [root, forms] of spellings) {
    const entry = vocabulary.get(root);
    if (!entry) continue;
    let best = 0;
    for (const [word, count] of forms) {
      if (count > best || (count === best && word < entry.word)) {
        best = count;
        entry.word = word;
      }
    }
  }
  return { blocks: indexed, pages, vocabulary, words: [...words] };
}

/** The words of a block that are not stopwords (at least 1). */
function meaningfulCount(item: IndexedBlock): number {
  const count = item.words.filter(
    (word) => word.length > 1 && !STOPWORDS.has(word),
  ).length;
  return Math.max(1, count);
}

function weightOf(item: IndexedBlock): number {
  const { block } = item;
  if (item.crumb) return BREADCRUMB_WEIGHT;
  if (block.type === "page") return TITLE_WEIGHT;
  if (block.type === "heading") return HEADING_WEIGHT;
  // The description is the first text block, `<page id>-0`; a card's keywords
  // weigh like it, and sit in the same section.
  if (block.id === `${block.page_id}-0` || block.hidden) {
    return DESCRIPTION_WEIGHT;
  }
  return TEXT_WEIGHT;
}

type QueryToken = {
  stem: string;
  /** The folded word, for the prefix match of the word being typed. */
  word: string;
  prefix: boolean;
  /** The stems that, all in a title or a heading, stand for this word. */
  related?: string[];
  /** The words that stand in for this one, and their stems. */
  alternatives?: { words: string[]; stems: string[] };
};

export type ParsedQuery = {
  /** The folded words of the query, as searched: acronyms spelled out, typos mended. */
  words: string[];
  /** Every word of the query, stopwords included, as stems (the phrase). */
  phrase: string[];
  /** The distinct words that score. */
  tokens: QueryToken[];
};

// "k = 2", "k=2,58": the coverage factor, written the way a certificate writes
// its value. "k" alone is a one-letter word and would score nothing.
const COVERAGE_FACTOR = /(?<![\p{L}\p{N}])k\s*=\s*\d+(?:[.,]\d+)?/giu;

/** The words of a query: an acronym is what it stands for, a page phrase its page. */
function queryWords(query: string): string[] {
  const raw = joinEHyphen(
    query.replace(COVERAGE_FACTOR, "fator de abrangência"),
  )
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
  const words: string[] = [];
  for (const word of raw) {
    const acronym = ACRONYMS.get(fold(word));
    const expansion = EXPANSIONS.get(fold(word));
    if (expansion) {
      words.push(...expansion);
    } else if (acronym && (raw.length === 1 || word === word.toUpperCase())) {
      words.push(...acronym);
    } else {
      words.push(...tokenize(word));
    }
  }
  for (let i = 0; i < words.length - 1; i++) {
    const phrase = PAGE_PHRASES.find(
      ({ words: named }) => words[i] === named[0] && words[i + 1] === named[1],
    );
    if (phrase) words.splice(i, 2, phrase.replacement);
  }
  // "admin" alone: the role, and the permissions it has.
  const [only] = words;
  if (words.length === 1 && only !== undefined && ROLE_ALONE.has(only)) {
    words.push("permissao");
  }
  // "técnico pode": the role stays, "pode" asks for the permissions.
  for (let i = 1; i < words.length; i++) {
    const word = words[i];
    const before = words[i - 1];
    if (
      word !== undefined &&
      before !== undefined &&
      CAN_WORDS.has(word) &&
      ROLE_WORDS.has(before)
    ) {
      words[i] = "permissao";
    }
  }
  return mergeProduct(words);
}

/** Whether two words are one insertion, deletion, substitution or swap apart. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  const restA = a.slice(start);
  const restB = b.slice(start);
  if (restA.length === restB.length) {
    // One substitution, or two letters swapped.
    return (
      restA.slice(1) === restB.slice(1) ||
      (restA[0] === restB[1] &&
        restA[1] === restB[0] &&
        restA.slice(2) === restB.slice(2))
    );
  }
  const [longer, shorter] =
    restA.length > restB.length ? [restA, restB] : [restB, restA];
  return longer.slice(1) === shorter;
}

/**
 * A word the index does not have, as the nearest word it does (one edit, the
 * commonest): "incertesa" → "incerteza". A word being typed that starts a
 * word of the index is not a typo yet.
 */
function mendWords(
  index: SearchIndex,
  words: string[],
  typing: boolean,
): string[] {
  return words.map((word, position) => {
    if (word.length < 4 || STOPWORDS.has(word) || /\d/.test(word)) return word;
    if (index.vocabulary.has(stem(word)) || ALTERNATIVES.has(lightStem(word)))
      return word;
    const isTyped = typing && position === words.length - 1;
    if (isTyped && index.words.some((known) => known.startsWith(word)))
      return word;
    const light = lightStem(word);
    let best: { word: string; count: number } | undefined;
    for (const [root, entry] of index.vocabulary) {
      // Never a word that is no word of the query's (a stopword, a stub).
      if (root.length < MIN_MENDED_LENGTH || STOPWORDS.has(entry.word))
        continue;
      if (!withinOneEdit(light, root)) continue;
      if (
        !best ||
        entry.count > best.count ||
        (entry.count === best.count && entry.word < best.word)
      ) {
        best = entry;
      }
    }
    return best ? best.word : word;
  });
}

export function parseQuery(query: string, index?: SearchIndex): ParsedQuery {
  // The last word is still being typed unless the query ends with a space.
  const typing = !/\s$/.test(query);
  const spoken = queryWords(query);
  const words = index ? mendWords(index, spoken, typing) : spoken;
  const phrase = words.map(stem);
  const meaningful = words.filter(
    (word) => !STOPWORDS.has(word) && word.length > 1,
  );
  // A query of stopwords alone ("de", "quem pode") asks for nothing.
  const scoring = meaningful;
  const last = words[words.length - 1];
  const tokens: QueryToken[] = [];
  const seen = new Set<string>();
  for (const word of scoring) {
    const root = stem(word);
    if (seen.has(root)) continue;
    seen.add(root);
    const related = RELATED.get(root);
    const alternative = ALTERNATIVES.get(root);
    tokens.push({
      stem: root,
      word,
      prefix: typing && word === last && word.length >= 3,
      ...(related && { related }),
      ...(alternative && {
        alternatives: { words: alternative, stems: alternative.map(stem) },
      }),
    });
  }
  return { words, phrase, tokens };
}

/** How well a block matches a word: 1 for the word, less for a prefix or a related concept, 0 for none. */
function matchQuality(item: IndexedBlock, token: QueryToken): number {
  if (item.stemSet.has(token.stem)) return 1;
  if (token.prefix && item.words.some((word) => word.startsWith(token.word))) {
    return PREFIX_QUALITY;
  }
  if (
    token.related &&
    item.block.type !== "text" &&
    token.related.every((related) => item.stemSet.has(related))
  ) {
    return RELATED_QUALITY;
  }
  if (token.alternatives?.stems.some((other) => item.stemSet.has(other))) {
    return ALTERNATIVE_QUALITY;
  }
  return 0;
}

function hasPhrase(item: IndexedBlock, phrase: string[]): boolean {
  if (phrase.length < 2 || item.stems.length < phrase.length) return false;
  const last = item.stems.length - phrase.length;
  for (let start = 0; start <= last; start++) {
    let matched = true;
    for (let offset = 0; offset < phrase.length; offset++) {
      if (item.stems[start + offset] !== phrase[offset]) {
        matched = false;
        break;
      }
    }
    if (matched) return true;
  }
  return false;
}

function startsWithQuery(item: IndexedBlock, parsed: ParsedQuery): boolean {
  const first = parsed.tokens[0];
  if (!first) return false;
  const head = item.words[0];
  if (head === undefined) return false;
  return (
    item.stems[0] === first.stem ||
    (first.alternatives?.stems.includes(item.stems[0] ?? "") ?? false) ||
    (first.prefix && head.startsWith(first.word))
  );
}

/**
 * A landing card that leads to a page of the docs is that page's other name:
 * it is listed only when the page itself is not. A card that leaves the docs
 * (the hosting guide) has no page behind it and stays.
 */
export function dropDuplicateCards(ranked: RankedPage[]): RankedPage[] {
  const listed = new Set(
    ranked.filter(({ page }) => !isCardPage(page)).map(({ page }) => page.url),
  );
  return ranked.filter(
    ({ page }) => !(isCardPage(page) && !page.external && listed.has(page.url)),
  );
}

/** Ranks the pages of the index for a query, best first. */
export function rankPages(index: SearchIndex, query: string): RankedPage[] {
  const parsed = parseQuery(query, index);
  if (parsed.tokens.length === 0) return [];
  const { tokens, phrase } = parsed;

  type PageState = {
    /** Per token: the best weighted match and the sum of the others. */
    best: number[];
    extra: number[];
    hits: { item: IndexedBlock; score: number }[];
    title?: IndexedBlock;
    multiplier: number;
    titleStarts: boolean;
    /** The share of the title's words the query covers: a short title the query fills is the better named page. */
    titleShare: number;
    /** Per section (a heading's `url`, an intro paragraph's id, "" for the title, the description and the trail): the query's words it holds. */
    sections: Map<string, Set<number>>;
  };
  const states = new Map<string, PageState>();
  const stateOf = (pageId: string): PageState => {
    let state = states.get(pageId);
    if (!state) {
      state = {
        best: tokens.map(() => 0),
        extra: tokens.map(() => 0),
        hits: [],
        multiplier: 1,
        titleStarts: false,
        titleShare: 0,
        sections: new Map(),
      };
      states.set(pageId, state);
    }
    return state;
  };

  for (const item of index.blocks) {
    const { block } = item;
    const weight = weightOf(item);
    let covered = 0;
    let blockScore = 0;
    const qualities = tokens.map((token) => matchQuality(item, token));
    for (const quality of qualities) {
      if (quality > 0) {
        covered++;
        blockScore += quality;
      }
    }
    if (covered === 0) continue;

    const state = stateOf(block.page_id);
    // The title, the description and the sections' trail are one section; so is
    // a heading with its text. An intro paragraph (no heading) is its own.
    const sectionKey = block.url.includes("#")
      ? block.url
      : block.type === "text" && weight !== DESCRIPTION_WEIGHT
        ? block.id
        : "";
    const held = state.sections.get(sectionKey) ?? new Set<number>();
    state.sections.set(sectionKey, held);
    qualities.forEach((quality, i) => {
      if (quality === 0) return;
      held.add(i);
      const value = weight * quality;
      if (value > state.best[i]) {
        state.extra[i] += state.best[i];
        state.best[i] = value;
      } else {
        state.extra[i] += value;
      }
    });

    // How the query as a whole shows up in this block; the page keeps the
    // best, and the block's own score favours the block holding most of it.
    let multiplier = 1;
    if (hasPhrase(item, phrase)) {
      multiplier = item.crumb
        ? PHRASE_IN_CRUMB
        : block.type === "page"
          ? PHRASE_IN_TITLE
          : block.type === "heading"
            ? PHRASE_IN_HEADING
            : weight === DESCRIPTION_WEIGHT
              ? PHRASE_IN_DESCRIPTION
              : PHRASE_IN_TEXT;
    } else if (covered === tokens.length) {
      if (item.crumb) multiplier = ALL_IN_CRUMB;
      else if (block.type === "page") multiplier = ALL_IN_TITLE;
      else if (block.type === "heading") multiplier = ALL_IN_HEADING;
    }
    if (multiplier > state.multiplier) state.multiplier = multiplier;
    if (item.crumb) continue;
    if (block.type === "page") {
      state.title = item;
      state.titleStarts = startsWithQuery(item, parsed);
      state.titleShare = Math.min(1, covered / meaningfulCount(item));
    } else {
      // A block also holds what the heading it sits under matches.
      let inherited = 0;
      if (item.section) {
        const section = item.section;
        tokens.forEach((token, i) => {
          if (qualities[i] === 0) {
            inherited +=
              SECTION_SHARE * HEADING_WEIGHT * matchQuality(section, token);
          }
        });
      }
      if (!block.hidden) {
        state.hits.push({
          item,
          score: weight * blockScore * multiplier + inherited,
        });
      }
    }
  }

  // The product's name is the landing page's own word.
  const product = tokens.length === 1 && tokens[0]?.stem === PRODUCT;
  const ranked: RankedPage[] = [];
  for (const [pageId, state] of states) {
    const title = state.title ?? index.pages.get(pageId);
    if (!title) continue;
    const covered = state.best.filter((value) => value > 0).length;
    const coverage = covered / tokens.length;
    const base =
      state.best.reduce(
        (sum, value, i) =>
          sum +
          value +
          Math.min(state.extra[i], EXTRA_MATCH_CAP) * EXTRA_MATCH_FACTOR,
        0,
      ) / tokens.length;
    const landing = title.block.url === "/" && !product;
    const together = Math.max(
      0,
      ...[...state.sections.values()].map((held) => held.size),
    );
    const scattered = tokens.length > 1 && together < tokens.length;
    const score =
      base *
      (scattered ? SCATTER_FACTOR : 1) *
      coverage *
      coverage *
      state.multiplier *
      (state.titleStarts ? TITLE_START_FACTOR : 1) *
      (1 + TITLE_SHARE_FACTOR * state.titleShare) *
      (landing ? LANDING_FACTOR : 1);
    state.hits.sort((a, b) => b.score - a.score);
    ranked.push({
      page: title.block,
      blocks: state.hits
        .slice(0, MAX_BLOCKS_PER_PAGE)
        .map((hit) => hit.item.block),
      score,
    });
  }
  ranked.sort(
    (a, b) => b.score - a.score || a.page.id.localeCompare(b.page.id),
  );
  const best = ranked[0]?.score ?? 0;
  const floor = Math.max(ABSOLUTE_FLOOR, best * RELATIVE_FLOOR);
  return ranked.filter((page) => page.score >= floor).slice(0, MAX_PAGES);
}

const ACCENT_CLASSES: Record<string, string> = {
  a: "[aáàâãä]",
  e: "[eéèêë]",
  i: "[iíìîï]",
  o: "[oóòôõö]",
  u: "[uúùûü]",
  c: "[cç]",
  n: "[nñ]",
};

/** A pattern for a folded word that matches it with or without accents. */
function accentInsensitive(folded: string): string {
  return [...folded].map((char) => ACCENT_CLASSES[char] ?? char).join("");
}

/**
 * The word a stem stands for, cut where its endings differ: "calibracao" and
 * "calibracoes" share "calibrac", "ordem" and "ordens" share "orde".
 */
function highlightRoot(word: string): string {
  const root = lightStem(word);
  if (root.endsWith("ao") && root.length > 4) return root.slice(0, -2);
  if (root.endsWith("em") && root.length > 4) return root.slice(0, -1);
  return root;
}

/** A word of the query as a pattern: whole for a stopword, with its endings otherwise. */
function wordPattern(word: string): string {
  // "Calibra Fácil" is written with or without the space.
  if (word === PRODUCT) {
    return `${accentInsensitive("calibra")}\\s?${accentInsensitive("facil")}`;
  }
  if (STOPWORDS.has(word) || word.length < 2) {
    return `${accentInsensitive(word)}(?![\\p{L}\\p{N}])`;
  }
  // "emitir" marks "emissão" too: every root of its concept.
  const roots = CONCEPT_ROOTS.get(stem(word)) ?? [highlightRoot(word)];
  return `(?:${roots.map(accentInsensitive).join("|")})[\\p{L}\\p{N}]*`;
}

/**
 * The regular expression that marks the query in a text: the words of the
 * query with their accents and endings optional, so "servico" marks
 * "Serviços". Whole words, the phrase first.
 */
export function highlightPattern(
  query: string,
  index?: SearchIndex,
): RegExp | null {
  const parsed = parseQuery(query, index);
  const { words } = parsed;
  const parts: string[] = [];
  if (words.length > 1) {
    parts.push(words.map(wordPattern).join("[^\\p{L}\\p{N}]+"));
  }
  for (const token of parsed.tokens) {
    parts.push(wordPattern(token.word));
    for (const other of token.alternatives?.words ?? []) {
      parts.push(wordPattern(other));
    }
  }
  if (parts.length === 0) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join("|")})`, "giu");
}
