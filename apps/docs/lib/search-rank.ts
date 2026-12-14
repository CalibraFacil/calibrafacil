export type Block = {
  id: string;
  page_id: string;
  type: "page" | "heading" | "text";
  content: string;
  breadcrumbs?: string[];
  url: string;
  external?: true;
  hidden?: true;
};

function isCardPage(block: Block): boolean {
  return block.page_id.startsWith("card:");
}

export type RankedPage = {
  page: Block;
  blocks: Block[];
  score: number;
};

type IndexedBlock = {
  block: Block;
  words: string[];
  stems: string[];
  stemSet: Set<string>;
  crumb?: true;
  section?: IndexedBlock;
};

export type SearchIndex = {
  blocks: IndexedBlock[];
  pages: Map<string, IndexedBlock>;
  vocabulary: Map<string, { word: string; count: number }>;
  words: string[];
};

const MAX_PAGES = 10;
const MAX_BLOCKS_PER_PAGE = 4;

const TITLE_WEIGHT = 5;
const DESCRIPTION_WEIGHT = 2.5;
const HEADING_WEIGHT = 2;
const BREADCRUMB_WEIGHT = 1.5;
const TEXT_WEIGHT = 1;
const RELATED_QUALITY = 0.8;
const SECTION_SHARE = 0.5;
const LANDING_FACTOR = 0.15;
const SCATTER_FACTOR = 0.35;
const RELATIVE_FLOOR = 0.18;
const ABSOLUTE_FLOOR = 0.5;
const ALTERNATIVE_QUALITY = 0.9;
const MIN_MENDED_LENGTH = 5;
const PREFIX_QUALITY = 0.55;
const TITLE_START_FACTOR = 1.25;
const TITLE_SHARE_FACTOR = 0.4;
const EXTRA_MATCH_FACTOR = 0.05;
const EXTRA_MATCH_CAP = 20;

const PHRASE_IN_TITLE = 3;
const ALL_IN_TITLE = 2;
const PHRASE_IN_HEADING = 2.2;
const ALL_IN_HEADING = 1.6;
const PHRASE_IN_DESCRIPTION = 1.5;
const PHRASE_IN_TEXT = 1.3;
const PHRASE_IN_CRUMB = 1.6;
const ALL_IN_CRUMB = 1.2;

const STOPWORDS = new Set(
  (
    "a o as os um uma uns umas de da do das dos em no na nos nas por para pra " +
    "com sem e ou que se ao aos pelo pela pelos pelas como sobre entre ate ser " +
    "sao ja ha mais menos vs seu sua seus suas este esta isso isto quem pode podem"
  ).split(" "),
);

export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function joinEHyphen(text: string): string {
  return text
    .replace(/(?<![\p{L}\p{N}])e-(?=\p{L})/giu, "e")
    .replace(/(?<=\p{L})-e(?![\p{L}\p{N}])/giu, "e");
}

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

function tokenize(text: string): string[] {
  return mergeProduct(
    joinEHyphen(fold(text))
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
}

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

const CANONICAL = new Map<string, string>();
const CONCEPT_ROOTS = new Map<string, string[]>();
for (const { noun, forms, roots: spelledRoots } of CONCEPTS) {
  const key = lightStem(noun);
  CANONICAL.set(key, key);
  const roots = new Set<string>([key.endsWith("ao") ? key.slice(0, -2) : key]);
  for (const form of forms) {
    CANONICAL.set(lightStem(form), key);
    if (form.endsWith("ar") || form.endsWith("ir"))
      roots.add(form.slice(0, -2));
  }
  CONCEPT_ROOTS.set(key, spelledRoots ?? [...roots]);
}

export function stem(word: string): string {
  const light = lightStem(word);
  return CANONICAL.get(light) ?? light;
}

const ACRONYMS = new Map<string, string[]>([
  ["os", ["ordem", "de", "servico"]],
  ["nc", ["nao", "conformidade"]],
]);

const EXPANSIONS = new Map<string, string[]>([["2fa", ["dois", "fatores"]]]);

const PAGE_PHRASES: { words: string[]; replacement: string }[] = [
  { words: ["quem", "pode"], replacement: "permissao" },
  { words: ["quem", "podem"], replacement: "permissao" },
  { words: ["nfs", "e"], replacement: "nfse" },
  { words: ["nf", "e"], replacement: "nfe" },
];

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

const ALTERNATIVES = new Map<string, string[]>([
  ["laudo", ["certificado"]],
  ["key", ["chave"]],
  ["admin", ["administrador"]],
  ["owner", ["proprietario"]],
  ["ensaio", ["teste"]],
  ["deployment", ["hospedar", "hospedagem"]],
  ["instalar", ["hospedar"]],
  ["github", ["repositorio"]],
]);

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
  for (const item of indexed) {
    if (item.block.type === "text" && item.block.url.includes("#")) {
      item.section = headings.get(item.block.url);
    }
  }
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
  if (block.id === `${block.page_id}-0` || block.hidden) {
    return DESCRIPTION_WEIGHT;
  }
  return TEXT_WEIGHT;
}

type QueryToken = {
  stem: string;
  word: string;
  prefix: boolean;
  related?: string[];
  alternatives?: { words: string[]; stems: string[] };
};

export type ParsedQuery = {
  words: string[];
  phrase: string[];
  tokens: QueryToken[];
};

const COVERAGE_FACTOR = /(?<![\p{L}\p{N}])k\s*=\s*\d+(?:[.,]\d+)?/giu;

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
  const [only] = words;
  if (words.length === 1 && only !== undefined && ROLE_ALONE.has(only)) {
    words.push("permissao");
  }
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

function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  const restA = a.slice(start);
  const restB = b.slice(start);
  if (restA.length === restB.length) {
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
  const typing = !/\s$/.test(query);
  const spoken = queryWords(query);
  const words = index ? mendWords(index, spoken, typing) : spoken;
  const phrase = words.map(stem);
  const meaningful = words.filter(
    (word) => !STOPWORDS.has(word) && word.length > 1,
  );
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

export function dropDuplicateCards(ranked: RankedPage[]): RankedPage[] {
  const listed = new Set(
    ranked.filter(({ page }) => !isCardPage(page)).map(({ page }) => page.url),
  );
  return ranked.filter(
    ({ page }) => !(isCardPage(page) && !page.external && listed.has(page.url)),
  );
}

export function rankPages(index: SearchIndex, query: string): RankedPage[] {
  const parsed = parseQuery(query, index);
  if (parsed.tokens.length === 0) return [];
  const { tokens, phrase } = parsed;

  type PageState = {
    best: number[];
    extra: number[];
    hits: { item: IndexedBlock; score: number }[];
    title?: IndexedBlock;
    multiplier: number;
    titleStarts: boolean;
    titleShare: number;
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

function accentInsensitive(folded: string): string {
  return [...folded].map((char) => ACCENT_CLASSES[char] ?? char).join("");
}

function highlightRoot(word: string): string {
  const root = lightStem(word);
  if (root.endsWith("ao") && root.length > 4) return root.slice(0, -2);
  if (root.endsWith("em") && root.length > 4) return root.slice(0, -1);
  return root;
}

function wordPattern(word: string): string {
  if (word === PRODUCT) {
    return `${accentInsensitive("calibra")}\\s?${accentInsensitive("facil")}`;
  }
  if (STOPWORDS.has(word) || word.length < 2) {
    return `${accentInsensitive(word)}(?![\\p{L}\\p{N}])`;
  }
  const roots = CONCEPT_ROOTS.get(stem(word)) ?? [highlightRoot(word)];
  return `(?:${roots.map(accentInsensitive).join("|")})[\\p{L}\\p{N}]*`;
}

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
