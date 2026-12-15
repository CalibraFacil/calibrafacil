import { approvalName, compactKey, familyPattern, hasWildcard } from "./keys";
import type {
  ActCategory,
  ActRef,
  ApprovalStatus,
  ModelPlate,
  NamedModel,
  PamList,
  PamListing,
  PlateBound,
} from "./types";

const BLOCK_PAGE =
  /Aplica[cç][aã]o\s+Bloqueada|Request Rejected|Access Denied/i;

export function isBlockPage(html: string): boolean {
  return BLOCK_PAGE.test(html);
}

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  nbsp: " ",
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  ordm: "º",
  ordf: "ª",
  deg: "°",
  raquo: "»",
};

function oneSpace(text: string): string {
  return text.replace(/\s+/g, " ");
}

function withoutTags(fragment: string): string {
  let out = "";
  let from = 0;
  for (;;) {
    const open = fragment.indexOf("<", from);
    if (open < 0) break;
    const close = fragment.indexOf(">", open);
    if (close < 0) break;
    out += `${fragment.slice(from, open)} `;
    from = close + 1;
  }
  return out + fragment.slice(from);
}

export function htmlText(fragment: string): string {
  return withoutTags(fragment)
    .replace(/&#(\d+);/g, (_, code: string) =>
      String.fromCodePoint(Number(code)),
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, code: string) =>
      String.fromCodePoint(Number.parseInt(code, 16)),
    )
    .replace(
      /&([a-z]+);/gi,
      (whole, name: string) => NAMED_ENTITIES[name.toLowerCase()] ?? whole,
    )
    .replaceAll("\uFB01", "fi")
    .replaceAll("\uFB02", "fl")
    .replace(/\s+/g, " ")
    .trim();
}

function readStatus(text: string): ApprovalStatus | null {
  const value = text
    .replace(/^Situa[cç][aã]o:\s*/i, "")
    .trim()
    .toLowerCase();
  if (value.startsWith("em vigor")) return "em_vigor";
  if (value.startsWith("revisto")) return "revisto";
  if (value.startsWith("prazo de validade expirado")) return "expirado";
  if (value.startsWith("revogado")) return "revogado";
  return null;
}

const LISTING_HEADER =
  /^seq_ato=(\d+)"[^>]*> ?<strong> ?Portaria[^<]*?n[uú]mero ?(\d+) ?-? ?de ?(\d{1,2})\/(\d{1,2})\/(\d{4}) ?-- ?([^<]*)<\/strong>([\s\S]*?)(?:»|&raquo;) ?Informa/;

const SEQ_ATO = "seq_ato=";

function listingSegments(html: string): { at: number; text: string }[] {
  const starts: number[] = [];
  for (
    let at = html.indexOf(SEQ_ATO);
    at >= 0;
    at = html.indexOf(SEQ_ATO, at + 1)
  ) {
    starts.push(at);
  }
  return starts.map((at, index) => ({
    at,
    text: oneSpace(html.slice(at, starts[index + 1] ?? html.length)),
  }));
}

function listingDate(day: number, month: number, year: number): string {
  if (month > 12 || day > 31) return `${year}-01-01`;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function parseResultPage(html: string): PamListing[] {
  const rows: { at: number; listing: PamListing }[] = [];
  for (const segment of listingSegments(html)) {
    const match = LISTING_HEADER.exec(segment.text);
    if (!match) continue;
    const status = readStatus(htmlText(match[6] ?? ""));
    const [seqAto, number, day, month, year] = [
      match[1],
      match[2],
      match[3],
      match[4],
      match[5],
    ].map(Number);
    if (!status || !seqAto || !number || !day || !month || !year) continue;
    rows.push({
      at: segment.at,
      listing: {
        seqAto,
        number,
        year,
        date: listingDate(day, month, year),
        status,
        ementa: htmlText(match[7] ?? ""),
        hasPdf: false,
      },
    });
  }
  return rows.map(({ at, listing }, index) => {
    const end = rows[index + 1]?.at ?? html.length;
    const pdf = /PAM(\d+)\.pdf/i.exec(html.slice(at, end));
    return {
      ...listing,
      hasPdf: pdf !== null && Number(pdf[1]) === listing.seqAto,
    };
  });
}

const ARTICLE_LEAD = /^[ \-–•]*(?:Art\.? ?1[ºo°]? ?[-–.]? ?)?/i;

export function actCategoryOf(ementa: string): ActCategory {
  const body = oneSpace(ementa).replace(ARTICLE_LEAD, "");
  const verb = body.split(/[\s,]/)[0]?.toLowerCase() ?? "";
  if (verb === "") return "outro";
  if (verb.startsWith("aprov")) {
    const next = /^\S+ ?,? ?(?:a |o )?(inclus|altera|modifica|substitui)/i.exec(
      body,
    );
    if (!next) return "aprovacao";
    return next[1]?.toLowerCase().startsWith("inclus")
      ? "inclusao"
      : "alteracao";
  }
  if (verb.startsWith("inclu")) return "inclusao";
  if (verb.startsWith("autoriz")) return "autorizacao";
  if (/^(alter|modific|dar|substitu|retific|consolid)/.test(verb)) {
    return "alteracao";
  }
  if (verb.startsWith("prorrog")) return "prorrogacao";
  if (verb.startsWith("revog")) return "revogacao";
  return "outro";
}

const MONTH_NAMES =
  "janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro";

function fourDigitYear(text: string): number {
  const value = Number(text);
  if (text.length === 4) return value;
  return value >= 70 ? 1900 + value : 2000 + value;
}

const LONG_ACT_REF = new RegExp(
  String.raw`n[.ºo°]{0,3}\s*0*(\d{1,4})\s*,?\s*de\s*\d{1,2}[ºo°]?\s*de\s*(?:${MONTH_NAMES})\s*de\s*(\d{4})`,
  "gi",
);
const SHORT_ACT_REF =
  /(?<![\d/.,])0*(\d{1,4})\s*\/{1,2}\s*(\d{4}|\d{2})(?![\d/])/g;

export function actRefs(text: string): ActRef[] {
  const found: { at: number; end: number; ref: ActRef }[] = [];
  for (const match of text.matchAll(LONG_ACT_REF)) {
    found.push({
      at: match.index,
      end: match.index + match[0].length,
      ref: { number: Number(match[1]), year: Number(match[2]) },
    });
  }
  for (const match of text.matchAll(SHORT_ACT_REF)) {
    const at = match.index;
    const before = text.slice(Math.max(0, at - 12), at);
    const afterNumberSign = /n[.ºo°]{1,3}s?\s*$/i.test(before);
    const continuesList =
      found.some((ref) => ref.end <= at && at - ref.end <= 12) &&
      /(?:\be|,|;)\s*(?:n[.ºo°]{1,3}\s*)?$/i.test(before);
    if (!afterNumberSign && !continuesList) continue;
    found.push({
      at,
      end: at + match[0].length,
      ref: { number: Number(match[1]), year: fourDigitYear(match[2] ?? "") },
    });
  }
  const seen = new Set<string>();
  return found
    .sort((a, b) => a.at - b.at)
    .map((entry) => entry.ref)
    .filter((ref) => {
      const key = `${ref.number}/${ref.year}`;
      const plausible = ref.number > 0 && ref.year >= 1950 && ref.year <= 2100;
      if (!plausible || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const CLASS_TOKEN = /^(?:I{1,4}|[1-4]|[ABC](?:\([HV]\))?|[EFM][1-3]|1A|0,5)$/;
const CLASS_PHRASE =
  /[Cc]lasses?\s+(?:de\s+[Ee]xatid[aã]o|[Mm]etrol[oó]gicas?)\s*:?\s*((?:[IVABCEFHM0-9(),\s]|\be\b|\bou\b)+)/g;

export function classesIn(text: string): string[] {
  const out: string[] = [];
  const add = (value: string) => {
    if (value !== "" && CLASS_TOKEN.test(value) && !out.includes(value)) {
      out.push(value);
    }
  };
  for (const match of text.matchAll(CLASS_PHRASE)) {
    for (const part of (match[1] ?? "").split(/\s*(?:,|\be\b|\bou\b|\s)\s*/)) {
      add(part.trim().replace(/\s+/g, ""));
    }
  }
  if (out.length === 0) {
    for (const match of text.matchAll(/\bclasse\s+(I{1,4})\b/g)) {
      add(match[1] ?? "");
    }
  }
  return out;
}

const NOT_A_BRAND =
  /^(?:ou nome do fabricante|do fabricante|de fabrica[cç][aã]o|registrada|comercial|nova|opcional)$|^(?:do\s+(?:modelo|item)|de\s+selagem)\b|^(?:se|que|ser|foi|passa|passam)\s/i;

const BRAND_PHRASE =
  /\b(?:a |as |de |da |na )?(?<!nov[ao]s? )(marcas?) ?:? (.+?)(?=,? (?:nas?|nos?|aos?|em|para|aprovad[oa]s?|que|com a inclus|do requerente|da requerente|fabricad[oa]s?|publicad[oa]s?|por ocasi|e condi|com uso|conforme|relativ)\b|[;:(]|\.(?: |$)|$)/gi;

function withoutTrailing(text: string, chars: string): string {
  let end = text.length;
  while (end > 0 && chars.includes(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}

function cleanBrand(raw: string): string {
  const unquoted = withoutTrailing(
    oneSpace(raw)
      .replace(/ - portaria\b.*$/i, "")
      .replace(/^["'“”‘’]+/, ""),
    "\"'“”‘’.",
  );
  return oneSpace(unquoted).trim();
}

export function brandsIn(ementa: string): string[] {
  const out: string[] = [];
  for (const match of oneSpace(ementa).matchAll(BRAND_PHRASE)) {
    const plural = (match[1] ?? "").toLowerCase() === "marcas";
    const captured = (match[2] ?? "").trim();
    const list = plural ? captured : (captured.split(",")[0] ?? "");
    for (const raw of list.split(/ ?, ?| e | ou | \/ /)) {
      const name = cleanBrand(raw);
      if (name.length < 2 || name.length > 60) continue;
      if (NOT_A_BRAND.test(name) || !/[A-Za-zÀ-ÿ]/.test(name)) continue;
      const known = out.some(
        (brand) => brand.toLowerCase() === name.toLowerCase(),
      );
      if (!known) out.push(name);
    }
  }
  return out;
}

const NOT_A_MODEL =
  /^(?:a|as|o|os|que|se|novos?|seguintes?|respectivos?|modelos?|da|de|do|fam[ií]lia|composta pelos|com|em|e|ou|opcional|opcionais|n[ºo°]|tipo|vers[aã]o)$/i;

const PROSE_START =
  /^(?:inclu[ií]r\b|alterar\b|autorizar\b|d[eaos]{1,2}\s|eletr[oô]nic|mec[aâ]nic|digita|anal[oó]gic|balan[cç]a|sistema|inclu[ií]d|pertinente|a\s+utiliza|quando|conforme|vaz[aã]o|classe|portaria|suspens|opcion|equil[ií]brio|instrumento|dotad|constantes|tod[oa]s|s[eé]ries?\s|na\s+vers|n[oa]s?\s|para\s|corrig|designa|como\s|inmetro|n\.?[ºo°]\s*\d|dar\s|tipo\s|altera|sensor|com\s|abaixo|acima|supra|referid|citad|anex[oa]\b|descrit)/i;

const TOP_LEVEL_SEPARATOR = /\s*;\s*|,\s+|(?<!\d),|,(?!\d)|\s+e\s+|\s+ou\s+/g;
const GROUP_SEPARATOR =
  /\s*;\s*|\s*,\s+|(?<!\d)\s*,\s*|\s*,(?!\d)\s*|\s*\/\s*|\s+e\s+|\s+ou\s+/;

function expandGroups(list: string): string {
  let text = list;
  for (let guard = 0; guard < 24; guard += 1) {
    const open = text.indexOf("(");
    if (open < 0) break;
    const close = text.indexOf(")", open);
    const inner = text.slice(open + 1, close < 0 ? undefined : close);
    let after = close < 0 ? "" : text.slice(close + 1);
    const suffix = /^\/[A-Za-z0-9.-]+/.exec(after)?.[0] ?? "";
    after = after.slice(suffix.length);
    const before = text.slice(0, open);
    let start = 0;
    for (const separator of before.matchAll(TOP_LEVEL_SEPARATOR)) {
      start = separator.index + separator[0].length;
    }
    const prefix = before
      .slice(start)
      .replace(/[\s\-–:]+$/, "")
      .trim();
    const endings = inner
      .split(GROUP_SEPARATOR)
      .map((ending) => ending.replace(/^(?:e|ou)\s+/i, "").trim())
      .filter((ending) => ending !== "" && !/^(?:e|ou)$/i.test(ending));
    const expanded =
      endings.length > 1
        ? endings
            .map((ending) => `${prefix ? `${prefix} ` : ""}${ending}${suffix}`)
            .join(", ")
        : `${prefix}${suffix}`;
    text = `${before.slice(0, start)}${expanded}${after}`;
  }
  return text.replaceAll(")", "");
}

const MODEL_RANGE =
  /(?<![A-Za-z0-9])((?:[A-Za-z]+\s+)?[A-Za-z0-9./-]{0,30}?)(\d+)([A-Za-z0-9./-]{0,30})\s+a\s+\1(\d+)\3(?![A-Za-z0-9])/g;

function expandRanges(list: string): string {
  if (list.length > 2000) return list;
  return list.replace(
    MODEL_RANGE,
    (whole, prefix: string, from: string, suffix: string, to: string) => {
      if (`${prefix}${suffix}`.trim() === "") return whole;
      const first = Number(from);
      const last = Number(to);
      if (!(last > first) || last - first > 120) return whole;
      return Array.from(
        { length: last - first + 1 },
        (_, offset) => `${prefix}${first + offset}${suffix}`,
      ).join(", ");
    },
  );
}

function cleanModelPart(part: string): string {
  return part
    .replace(/^(?:(?:e|os|o|modelos?|fam[ií]lia)\s+)+/i, "")
    .replace(/\s+(?:de|da|do|dos|das|para|com)$/i, "")
    .replace(/\s+(?:a|o|as|os)$/, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replaceAll("''", '"')
    .replace(/\s+/g, " ")
    .replace(/([A-Za-z0-9])-\s+(?=[A-Za-z0-9])/g, "$1-")
    .trim();
}

function splitUpperCaseE(part: string): string[] {
  const match = /^(.+?)\s+E\s+(\S.*)$/.exec(part);
  if (match?.[1] && match[2] && match[2].startsWith(match[1].slice(0, 2))) {
    return [match[1], match[2]];
  }
  return [part];
}

function fixedLength(segment: string): number {
  return segment.replace(/\.{3}|…|x{2,}/gi, "").replace(/[^A-Za-z0-9]/g, "")
    .length;
}

export function splitModels(list: string, family: boolean): NamedModel[] {
  const cleaned = withoutTrailing(oneSpace(list).replace(/^[ ,:]+/, ""), " ,")
    .replace(/^(?:da\s+)?fam[ií]lias?\s+(?:de\s+modelos\s+)?/i, "")
    .replace(/^de\s+modelos\s+/i, "")
    .replace(/\bcomposta\s+pelos\s+modelos\b/i, ",");
  const parts = oneSpace(
    expandRanges(expandGroups(cleaned).replace(/(\d{3,}),(?=\d{3,})/g, "$1, ")),
  )
    .split(/ ?; ?|, |(?<!\d),|,(?!\d)| e (?=\S)| ou /)
    .flatMap(splitUpperCaseE)
    .map(cleanModelPart)
    .filter(
      (part) =>
        part.length >= 1 &&
        part.length <= 40 &&
        /[A-Za-z0-9]/.test(part) &&
        !NOT_A_MODEL.test(part) &&
        !PROSE_START.test(part),
    );
  const out: NamedModel[] = [];
  for (const part of parts) {
    const slashes = part.split("/");
    const names =
      slashes.length > 1 &&
      slashes.every(
        (segment) => hasWildcard(segment, true) && fixedLength(segment) >= 2,
      )
        ? slashes
        : [part];
    for (const name of names) {
      const seen = out.some(
        (model) => model.name.toLowerCase() === name.toLowerCase(),
      );
      if (!seen) {
        out.push({ name, family: family || hasWildcard(name, false) });
      }
    }
  }
  return out;
}

const MODELS_END =
  / ?(?:, ?)?(?:(?:\b|(?<=\d))d[eao] (?:instrumentos?|balan[cç]as?|dispositivos?|medidor(?:es)?|hidr[oô]m[eê]tros?|pesos?|sistemas?|"?kit|ipna|indicador|equil[ií]brio|fabrica[cç][aã]o)\b|\bnas? portarias?\b|\bnas? fam[ií]lias?\b|\bna vers[aã]o\b|\bcom o\b|\bpara venda\b|\bclasses?\b|\bmarcas?\b|\bcom uso\b|\bcom os\b|\bcomo dispositivo|\baprovad[oa]s?\b|\bque\b|\bpara (?:instrumentos?|utiliza|medi[cç])|\bem formato\b|\bdo requerente\b|\bfabricad[oa]s?\b|\bpublicad[oa]s?\b|\bvaz[aã]o\b|\bconstantes?\b|\bdescrit[oa]s?\b|\babaixo\b|\bsupra\b|\bquando\b|\bconforme\b|\bincluíd|\bpertinentes?\b|[;(] ?$|\. |\.$|$)/i;

const MODELS_START =
  /\b(?:(?:os\s+)?modelos\s+que\s+constituem\s+(?:as\s+)?fam[ií]lias?|(?:os\s+)?modelos\s+da\s+linha|(?:diversos\s+)?modelos\s+(?:do\s+)?tipo|(?:a\s+)?linha|(a\s+)?fam[ií]lia\s+de\s+modelos|(os\s+)?modelos\s+das?\s+fam[ií]lias?|(a\s+)?fam[ií]lia|os\s+modelos|o\s+modelo|dos\s+modelos|do\s+modelo|nos\s+modelos|no\s+modelo|modelos?)\s*,?\s+/gi;

function modelsFrom(ementa: string): NamedModel[] {
  for (const match of ementa.matchAll(MODELS_START)) {
    const rest = ementa.slice(match.index + match[0].length);
    const family =
      /fam[ií]lia|linha|tipo/i.test(match[0]) ||
      /^(?:d[aeo]s?\s+)?fam[ií]lias?\b/i.test(rest);
    const end = rest.search(MODELS_END);
    const models = splitModels(end < 0 ? rest : rest.slice(0, end), family);
    if (models.length > 0) return models;
  }
  return [];
}

export function modelsIn(raw: string): NamedModel[] {
  const ementa = oneSpace(raw);
  const relative = /,? que aprovam?\b/i.exec(ementa);
  if (relative && /^\W*(?:incluir|autorizar|alterar|modificar)/i.test(ementa)) {
    const head = modelsFrom(ementa.slice(0, relative.index));
    if (head.length > 0) return head;
    const tail = ementa.slice(relative.index);
    const own = /, ?(?=(?:o|os) modelos?\b|(?:os )?modelos das? fam)/i.exec(
      tail,
    );
    if (own) {
      const found = modelsFrom(tail.slice(own.index + 1));
      if (found.length > 0) return found;
    }
  }
  return modelsFrom(ementa);
}

export type EmentaReading = {
  category: ActCategory;
  brands: string[];
  models: NamedModel[];
  classes: string[];
  refs: ActRef[];
  addsBrand: boolean;
};

export function readEmenta(raw: string): EmentaReading {
  const ementa = oneSpace(raw);
  const category = actCategoryOf(ementa);
  const addsBrand =
    /\b(?:incluir|autorizar|inclus[aã]o)\b[^.;]*?\b(?:a|as|da|das|uso\s+da|uso\s+das)\s+marcas?\b/i.test(
      ementa,
    ) &&
    !/\bmodelos?\b[^.;]*\bmarcas?\b[^.;]*\bna\s+portaria/i.test(
      ementa.slice(0, 40),
    );
  return {
    category,
    brands: brandsIn(ementa),
    models: modelsIn(ementa),
    classes: classesIn(ementa),
    refs: category === "aprovacao" ? [] : actRefs(ementa),
    addsBrand,
  };
}

export type ActScope =
  | "balanca"
  | "balanca_rodoviaria"
  | "indicador"
  | "hidrometro"
  | "peso_padrao"
  | "fora";

const AUTOMATIC_WEIGHING =
  /em\s+movimento|ferrovi|combust[ií]ve|bombas?\s+medidora|abastec|tax[ií]metro|din[aâ]mic|totalizador|pesagem\s+autom[aá]tica|instrumentos?\s+de\s+pesagem\s+autom[aá]tic|funcionamento\s+autom[aá]tico|classe\s+de\s+exatid[aã]o\s+(?:0,5|1a|y)/i;

export function scopeOf(list: PamList, ementa: string): ActScope {
  if (list === "hidrometro") return "hidrometro";
  if (list === "peso") return "peso_padrao";
  const text = ementa.toLowerCase();
  if (AUTOMATIC_WEIGHING.test(text) && !/n[aã]o\s+autom[aá]tic/i.test(text)) {
    return "fora";
  }
  if (list === "indicador") return "indicador";
  if (
    /dispositivos?\s+indicador/i.test(text) &&
    !/instrumentos?\s+de\s+pesagem\s+n[aã]o/i.test(text)
  ) {
    return "indicador";
  }
  if (/rodovi|ve[ií]culos|caminh/i.test(text)) return "balanca_rodoviaria";
  return "balanca";
}

export function pamListOf(ementa: string): PamList | null {
  const text = ementa.toLowerCase();
  if (
    /bomba|tax[ií]metro|combust[ií]ve|cronot[aá]c[oó]grafo|etil[oô]metro|velocidade|energia\s+el[eé]tric/.test(
      text,
    )
  ) {
    return null;
  }
  if (/hidr[oô]metro|volume de [aá]gua/.test(text)) return "hidrometro";
  const weighing =
    /pesagem|balan[cç]as?\b|c[eé]lulas?\s+de\s+carga|\bipna\b/.test(text);
  const approvesIndicator =
    /^\W*(?:aprovar|incluir|autorizar)\b[^.]*?\b(?:o|os)\s+(?:modelos?\s+\S+\s+de\s+)?dispositivos?\s+indicador/.test(
      text,
    );
  if (
    approvesIndicator ||
    (!weighing && /dispositivos?\s+indicador|\bindicador(?:es)?\b/.test(text))
  ) {
    return "indicador";
  }
  if (weighing) return "balanca";
  if (/\bpesos?\b/.test(text)) return "peso";
  return null;
}

function looksLikeCode(code: string): boolean {
  return code.length <= 30 && !/[a-zà-ÿ]{3,}/.test(code) && !/[À-ÿ]/.test(code);
}

const MEMBER_ROW = /^\s*([A-Z][A-Z0-9]*(?:[-./][A-Z0-9]+)*)\s+(?:\d|Ø)/;
const SPACED_MEMBER_ROW =
  /^\s*([A-Z][A-Z0-9]*\s+\d[A-Z0-9]*(?:[-./][A-Z0-9]+)*)\s+(?:\d|Ø)/;
const CODE = String.raw`[A-Z0-9][A-Z0-9]*(?:[-./][A-Z0-9]+)*`;
const CODES_ONLY = new RegExp(
  String.raw`^\s*(?:Modelos?\s+)?(${CODE}(?:\s+${CODE})*)\s*$`,
);

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function positionsOf(text: string, pattern: RegExp): number[] {
  return Array.from(text.matchAll(pattern), (match) => match.index);
}

function firstAtLeast(
  sorted: readonly number[],
  value: number,
): number | undefined {
  let low = 0;
  let high = sorted.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if ((sorted[middle] ?? Number.POSITIVE_INFINITY) < value) low = middle + 1;
    else high = middle;
  }
  return sorted[low];
}

const ANNEX_START = /Anexo \d+ ?[–-]/gi;
const ANNEX_NEXT = / Anexo \d+/iy;

export function annexModelLists(flat: string): string[] {
  const dots = positionsOf(flat, /\./g);
  const modelWords = positionsOf(flat, /\bmodelos /gi);
  const nextAnnexes = positionsOf(flat, / Anexo \d/gi);
  const lists: string[] = [];
  const start = new RegExp(ANNEX_START.source, "gi");
  let from = 0;
  for (;;) {
    start.lastIndex = from;
    const annex = start.exec(flat);
    if (!annex) break;
    from = annex.index + 1;
    const afterPrefix = annex.index + annex[0].length;
    const word = firstAtLeast(modelWords, afterPrefix);
    const firstDot = firstAtLeast(dots, afterPrefix);
    if (word === undefined) continue;
    if (firstDot !== undefined && firstDot < word) continue;
    const capture = word + "modelos ".length;
    const dot = firstAtLeast(dots, capture);
    const next = firstAtLeast(nextAnnexes, capture);
    if (next !== undefined && (dot === undefined || next < dot)) {
      const sticky = new RegExp(ANNEX_NEXT.source, "iy");
      sticky.lastIndex = next;
      const terminator = sticky.exec(flat);
      lists.push(flat.slice(capture, next));
      from = next + (terminator?.[0].length ?? 0);
      continue;
    }
    if (dot !== undefined) {
      const afterDot = flat.charAt(dot + 1);
      if (dot + 1 < flat.length && afterDot !== " ") continue;
      lists.push(flat.slice(capture, dot));
      from = dot + 1 + (afterDot === " " ? 1 : 0);
      continue;
    }
    lists.push(flat.slice(capture));
    from = flat.length;
  }
  return lists;
}

export function familyMembersIn(
  text: string,
  models: readonly NamedModel[],
): string[] {
  const families = models.flatMap((model) => {
    const pattern = model.family ? familyPattern(model.name, true) : null;
    if (!pattern) return [];
    return [
      {
        own: compactKey(model.name),
        matcher: new RegExp(pattern),
        spaced: /\S\s+\d/.test(model.name.trim()),
      },
    ];
  });
  if (families.length === 0) return [];
  const members: string[] = [];
  const seen = new Set<string>();
  const spacedFamilies = families.filter((family) => family.spaced);
  const take = (code: string, among = families): boolean => {
    const key = compactKey(code);
    if (seen.has(key) || !/\d/.test(key) || !looksLikeCode(code)) return false;
    const belongs = among.some(
      (family) => family.own !== key && family.matcher.test(key),
    );
    if (!belongs) return false;
    seen.add(key);
    members.push(code.replace(/\s+/g, " "));
    return true;
  };
  const infixRows = models
    .filter(
      (model) =>
        model.family &&
        !hasWildcard(model.name, true) &&
        /\S\s+\S/.test(model.name.trim()),
    )
    .map((model) => {
      const words = model.name.trim().split(/\s+/).map(escapeRegExp);
      return new RegExp(
        String.raw`^\s*(${words.join(String.raw`(?:\s+\d[A-Z0-9/.-]*)*\s+`)})\s+(?:\d|Ø)`,
      );
    });
  const tableRows: string[] = [];
  let inTable = false;
  for (const line of text.split("\n")) {
    if (/^\s*Modelos?\b.*(?:Classe|Carga)|^\s*Tabela\s*1\b/i.test(line)) {
      inTable = true;
    } else if (/^\s*\d{1,2}\s+[A-ZÀ-Ú]{4,}/.test(line)) {
      inTable = false;
    }
    const across = /^\s*(?:Modelos?|Fam[ií]lia)\s{2,}(\S.*)$/.exec(line)?.[1];
    if (across) {
      for (const cell of across.split(/\s{2,}/)) take(cell.trim());
    }
    for (const row of infixRows) {
      const hit = row.exec(line)?.[1];
      if (hit && /\d/.test(hit) && looksLikeCode(hit)) {
        const key = compactKey(hit);
        if (!seen.has(key)) {
          seen.add(key);
          members.push(hit.replace(/\s+/g, " "));
        }
      }
    }
    const spacedRow =
      spacedFamilies.length > 0 ? SPACED_MEMBER_ROW.exec(line)?.[1] : undefined;
    if (spacedRow && take(spacedRow, spacedFamilies)) continue;
    const row = MEMBER_ROW.exec(line)?.[1];
    if (row) {
      take(row);
      if (inTable) tableRows.push(row);
      continue;
    }
    const codes = CODES_ONLY.exec(line)?.[1];
    if (codes) {
      for (const code of codes.split(/\s+/)) take(code);
    }
  }
  if (members.length === 0) {
    for (const list of annexModelLists(oneSpace(text))) {
      for (const cell of list.split(/ ?, ?| e /)) {
        take(cell.trim());
      }
    }
  }
  if (members.length === 0) {
    for (const code of tableRows) {
      const key = compactKey(code);
      const own = families.some((family) => family.own === key);
      if (!seen.has(key) && /\d/.test(key) && !own) {
        seen.add(key);
        members.push(code);
      }
    }
  }
  return members;
}

function tableModels(text: string): string[] {
  const out: string[] = [];
  let inTable = false;
  for (const line of text.split("\n")) {
    if (/^\s*Modelos?\s+Classe/i.test(line)) inTable = true;
    else if (/^\s*Art\.?\s*\d/i.test(line)) inTable = false;
    const code = inTable ? MEMBER_ROW.exec(line)?.[1] : undefined;
    if (code && /\d/.test(code) && !out.includes(code)) out.push(code);
  }
  return out;
}

function considerandoBrand(flat: string, model: string | undefined) {
  const sentences = flat.split(/\bConsiderando\b/i).slice(1);
  const own = model
    ? sentences.filter((sentence) => sentence.includes(model))
    : [];
  for (const sentence of [...own, ...sentences]) {
    const brand = brandsIn(sentence)[0];
    if (brand) return brand;
  }
  return null;
}

export type ActText = {
  name: string | null;
  parent: ActRef | null;
  requerente: { name: string; cnpj: string | null } | null;
  fabricante: { name: string; country: string | null } | null;
  country: string | null;
  brand: string | null;
  models: NamedModel[];
  members: string[];
  plate: ModelPlate;
  confidence: number;
};

export function actNumber(text: string): number | undefined {
  const trimmed = text.trim();
  if (!/^-?\d[\d.]*(?:,\d+)?$/.test(trimmed)) return undefined;
  const value = Number(
    trimmed.replace(/\.(?=\d{3}(?:\D|$))/g, "").replace(",", "."),
  );
  return Number.isFinite(value) ? value : undefined;
}

const GRAMS: Readonly<Record<string, number>> = {
  mg: 0.001,
  g: 1,
  kg: 1000,
  t: 1_000_000,
};

type FoundBound = { from?: number; to?: number; unit: string };

function envelope(found: readonly FoundBound[]): PlateBound | undefined {
  if (found.length === 0) return undefined;
  const largest = found.reduce((best, candidate) =>
    (GRAMS[candidate.unit] ?? 1) > (GRAMS[best.unit] ?? 1) ? candidate : best,
  );
  const scale = (value: number, unit: string) =>
    Number(
      ((value * (GRAMS[unit] ?? 1)) / (GRAMS[largest.unit] ?? 1)).toPrecision(
        12,
      ),
    );
  const froms = found.flatMap((bound) =>
    bound.from === undefined ? [] : [scale(bound.from, bound.unit)],
  );
  const tos = found.flatMap((bound) =>
    bound.to === undefined ? [] : [scale(bound.to, bound.unit)],
  );
  return {
    ...(froms.length > 0 ? { from: Math.min(...froms) } : {}),
    ...(tos.length > 0 ? { to: Math.max(...tos) } : {}),
    unit: largest.unit,
  };
}

function afterLabel(text: string, label: RegExp): string | null {
  const match = label.exec(text);
  return match ? (match[1] ?? "").replace(/\s+/g, " ").trim() : null;
}

const MASS_UNIT = "(mg|g|kg|t)";
const NUMBER = String.raw`(-?\d[\d.]*(?:,\d+)?)`;
const NUL = String.fromCharCode(0);

function repairPdfText(raw: string): string {
  return raw
    .replaceAll("\r", "")
    .replaceAll("\uFB01", "fi")
    .replaceAll("\uFB02", "fl")
    .split(`Me ${NUL} ler`)
    .join("Mettler")
    .split(`Me${NUL}ler`)
    .join("Mettler")
    .split(` ${NUL} `)
    .join("ti")
    .split(NUL)
    .join("ti");
}

function readPlate(flat: string, classes: string[]): ModelPlate {
  const maxes: FoundBound[] = [
    ...flat.matchAll(
      new RegExp(
        String.raw`${NUMBER}\s*${MASS_UNIT}\s*[≤<]=?\s*Max\s*i?\s*[≤<]=?\s*${NUMBER}\s*${MASS_UNIT}`,
        "g",
      ),
    ),
  ].flatMap((match) => {
    const from = actNumber(match[1] ?? "");
    const to = actNumber(match[3] ?? "");
    if (from === undefined || to === undefined) return [];
    return [{ from, to, unit: match[4] ?? "g" }];
  });
  if (maxes.length === 0) {
    for (const match of flat.matchAll(
      new RegExp(
        String.raw`(?<![≤<]\s*)\bMax\s*i?\s*([≤<]=?|=)\s*${NUMBER}\s*${MASS_UNIT}`,
        "g",
      ),
    )) {
      const value = actNumber(match[2] ?? "");
      if (value === undefined) continue;
      const unit = match[3] ?? "g";
      maxes.push(
        match[1] === "="
          ? { from: value, to: value, unit }
          : { to: value, unit },
      );
    }
  }
  const lowerBounds = (symbol: string): FoundBound[] =>
    [
      ...flat.matchAll(
        new RegExp(
          String.raw`\b${symbol}\s*i?\s*[≥>]=?\s*${NUMBER}\s*${MASS_UNIT}`,
          "g",
        ),
      ),
    ].flatMap((match) => {
      const from = actNumber(match[1] ?? "");
      return from === undefined ? [] : [{ from, unit: match[2] ?? "g" }];
    });
  const exactD: FoundBound[] = [
    ...flat.matchAll(
      new RegExp(String.raw`\bd\s*i?\s*=\s*${NUMBER}\s*${MASS_UNIT}`, "g"),
    ),
  ].flatMap((match) => {
    const value = actNumber(match[1] ?? "");
    return value === undefined
      ? []
      : [{ from: value, to: value, unit: match[2] ?? "g" }];
  });
  const counts = [
    ...flat.matchAll(/\bn\s*i?\s*(?:max)?\s*[≤<]=?\s*(\d[\d.]*)/g),
  ].flatMap((match) => {
    const value = actNumber(match[1] ?? "");
    return value === undefined ? [] : [value];
  });
  const temperatures = [
    ...flat.matchAll(
      /(-?\s?\d{1,3})\s*°\s*C\s*(?:\/|a|até)\s*(-?\s?\d{1,3})\s*°\s*C/g,
    ),
  ].map((match) => ({
    from: Number((match[1] ?? "").replace(/\s/g, "")),
    to: Number((match[2] ?? "").replace(/\s/g, "")),
  }));
  const minimumLoad =
    /Carga\s+M[ií]nima\s*\(Min\)\s*(\d+\s*[.x×]\s*e\s*1?|\d[\d.,]*\s*(?:mg|g|kg|t)\b)/i.exec(
      flat,
    )?.[1];
  const max = envelope(maxes);
  const e = envelope(lowerBounds("e"));
  const d = envelope([...lowerBounds("d"), ...exactD]);
  const dEqualsE = /\bd\s*i?\s*=\s*e\s*i?\b/.test(flat);
  return {
    ...(classes.length > 0 ? { classes } : {}),
    ...(max ? { max } : {}),
    ...(e ? { e } : {}),
    ...(dEqualsE ? { dEqualsE: true } : d ? { d } : {}),
    ...(counts.length > 0 ? { n: { to: Math.max(...counts), unit: "" } } : {}),
    ...(minimumLoad ? { minLoad: minimumLoad.replace(/\s+/g, "") } : {}),
    ...(temperatures.length > 0
      ? {
          temperature: {
            from: Math.min(...temperatures.map((range) => range.from)),
            to: Math.max(...temperatures.map((range) => range.to)),
          },
        }
      : {}),
  };
}

export function readActText(raw: string): ActText {
  const text = repairPdfText(raw);
  const flat = text
    .replaceAll("\u0366", "º")
    .replace(/\bn\s*\.\s*([ºo°])/gi, "n.$1")
    .replace(/\s+/g, " ");
  const header =
    /Portaria[^,]{0,40}?n[.ºo°]{0,3}\s*0*(\d{1,4})\s*,\s*de\s+\d{1,2}[ºo°]?\s+de\s+[a-zç]+\s+de\s+(\d{4})/i.exec(
      flat,
    );
  const articleOne =
    /Art\.?\s*1[ºo°]?\s*[-–.]?\s*(.+?)(?:\s+e\s+condi[cç][õo]es|\s+Art\.?\s*2|$)/i.exec(
      flat,
    )?.[1] ??
    /\bresolve\s*:\s*(.+?)(?:\s+e\s+condi[cç][õo]es|\s+1\s*[-.]?\s*CARACTER|\s+1\s+REQUERENTE|$)/i.exec(
      flat,
    )?.[1] ??
    "";
  const articleHead = articleOne.replace(
    /\s+(?:que\s+)?pass(?:a|am)\s+a\s+(?:vigorar|ter)\b.*$|\s+(?:como\s+se\s+segue|como\s+a\s+seguir)\b.*$/i,
    "",
  );
  const reading = readEmenta(articleHead);
  const requerenteName = afterLabel(
    text,
    /REQUERENTE\s*\n\s*(?:Nome|Raz[aã]o\s+social)\s*:\s*([^\n]+)/i,
  );
  const cnpj =
    /CNPJ\s*(?:n[ºo°.]*)?\s*:?\s*(\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2})/i.exec(
      flat,
    )?.[1] ?? null;
  const fabricanteName = afterLabel(
    text,
    /FABRICANTE\s*\n\s*(?:Nome|Raz[aã]o\s+social)\s*:\s*([^\n]+)/i,
  );
  const fabricanteBlock =
    /FABRICANTE\s*\n([\s\S]{0,500}?)(?:\n\s*\d{1,2}\s+[A-ZÀ-Ú]{4,}|\n\s*\n|$)/.exec(
      text,
    )?.[1] ?? "";
  const address =
    /Endere[cç]o\s*:\s*([\s\S]*)/i
      .exec(fabricanteBlock)?.[1]
      ?.replace(/\s+/g, " ")
      .trim() ?? "";
  const country =
    afterLabel(text, /Pa[ií]s\s+de\s+Origem\s*:\s*([^\n]+)/i) ??
    (/[-–]\s*([A-ZÀ-Ú][A-Za-zÀ-ÿ ]{1,20}?)\s*\.?\s*$/
      .exec(address)?.[1]
      ?.trim() ||
      null);
  const brandLine = afterLabel(text, /\bMarcas?\s*:\s*([^\n]+)/);
  const modelsLine = afterLabel(text, /\bModelos?\s*:\s*([^\n]+)/);
  const classesLine = afterLabel(
    text,
    /Classes?\s+de\s+exatid[aã]o\s*:\s*([^\n]+)/i,
  );
  const fromBrandLine =
    brandLine
      ?.split(/\s+ou\s+|\s+e\s+|,/)[0]
      ?.replace(/[.\s]+$/, "")
      .trim() || null;
  const fromModelsLine =
    modelsLine === null
      ? []
      : modelsIn(
          `os modelos ${modelsLine.replace(/^fam[ií]lia\s+/i, "da família ")}`,
        );
  let models = fromModelsLine.length > 0 ? fromModelsLine : reading.models;
  if (
    models.length === 0 &&
    /\b(?:supra|referid[oa]s?|citad[oa]s?)\b/i.test(articleOne)
  ) {
    const related =
      /relativ[ao]s?\s+aos?\s+modelos?\s+(.+?),?\s+de\s+(?:instrumentos?|dispositivos?|balan[cç]as?)\b/i.exec(
        flat,
      )?.[1];
    models = (related ? splitModels(related, false) : []).filter((model) =>
      /\d/.test(model.name),
    );
  }
  if (
    models.length === 0 &&
    /\b(?:abaixo|anex[oa]|quadro|tabela)\b/i.test(articleOne)
  ) {
    models = tableModels(text).map((name) => ({ name, family: false }));
  }
  let laterBrand: string | null = null;
  for (const match of flat.matchAll(
    /Art\.?\s*[2-9]\s*[ºo°]?\s*[-–.]?\s*((?:Incluir|Aprovar|Autorizar\s+a\s+inclus[aã]o\s+d[oa]s?)\s*,?\s+(?:(?:os?|a)\s+)?(?:modelos?|fam[ií]lias?)\b.+?)(?=\s+Art\.?\s*\d|$)/gi,
  )) {
    const later = readEmenta(match[1] ?? "");
    for (const model of later.models) {
      const known = models.some(
        (existing) => existing.name.toLowerCase() === model.name.toLowerCase(),
      );
      if (!known) models = [...models, model];
    }
    if (!brandLine && later.brands[0] && !reading.brands[0]) {
      laterBrand = later.brands[0];
    }
  }
  const brand =
    fromBrandLine ??
    reading.brands[0] ??
    laterBrand ??
    considerandoBrand(flat, models[0]?.name);
  const fromClassesLine =
    classesLine === null ? [] : classesIn(`classes de exatidão ${classesLine}`);
  const classes =
    fromClassesLine.length > 0 ? fromClassesLine : reading.classes;
  const plate = readPlate(flat, classes);
  const confidence =
    (brand ? 0.3 : 0) +
    (models.length > 0 ? 0.3 : 0) +
    (plate.max ? 0.3 : 0) +
    (classes.length > 0 ? 0.1 : 0);
  const aditivo = /Aditiv[oa]s?\s+[àa]s?\s+Portarias?([^)]*)\)/i.exec(flat);
  const parents = aditivo ? actRefs(aditivo[1] ?? "") : [];
  const ownParent =
    reading.category === "aprovacao" ? null : (reading.refs[0] ?? null);
  return {
    name: header ? approvalName(Number(header[1]), Number(header[2])) : null,
    parent: parents[0] ?? ownParent,
    requerente: requerenteName ? { name: requerenteName, cnpj } : null,
    fabricante: fabricanteName ? { name: fabricanteName, country } : null,
    country,
    brand,
    models,
    members: familyMembersIn(text, models),
    plate,
    confidence: Math.round(confidence * 10) / 10,
  };
}

export type SealingPlanPoint = { code: string | null; label: string };

export type SealingPlan = {
  annexLabel: string;
  title: string;
  pdfPage: number | null;
  modelNames: string[];
  points: SealingPlanPoint[];
};

const SEALING_ANNEX_HEAD = /Anexo\s?(\d(?:\s?\d)?)\s?[–-]\s?/gi;
const SEALING_POINT_LINE = /^\s*(S\s?\d{1,2})\s*[–-]\s*(\S.*?)\s*$/;

function sealingModelNames(title: string): string[] {
  const at = title.search(/\bmodelos?\s/i);
  if (at < 0) return [];
  const list = title
    .slice(at)
    .replace(/^modelos?\s+(?:da\s+fam[ií]lia\s+)?/i, "")
    .replace(/[.\s]+$/, "");
  return list
    .split(/,|\s+e\s+/)
    .map((name) => name.trim())
    .filter((name) => /^[A-Z0-9][A-Za-z0-9 ./-]*$/.test(name));
}

function sealingPoints(text: string): SealingPlanPoint[] {
  const lines = text.split("\n");
  const heading = lines.findIndex((line) => /plano\s+de\s+selagem/i.test(line));
  if (heading < 0) return [];
  const seen = new Set<string>();
  const points: SealingPlanPoint[] = [];
  for (const line of lines.slice(heading, heading + 80)) {
    const match = SEALING_POINT_LINE.exec(line);
    if (!match) continue;
    const code = (match[1] ?? "").replace(/\s/g, "").toUpperCase();
    if (seen.has(code)) continue;
    seen.add(code);
    points.push({ code, label: (match[2] ?? "").replace(/\s+/g, " ") });
  }
  return points;
}

export function sealingPlansIn(raw: string): SealingPlan[] {
  const text = repairPdfText(raw);
  const flat = text.replace(/\s+/g, " ");
  const heads = [...flat.matchAll(new RegExp(SEALING_ANNEX_HEAD.source, "gi"))];
  const plans: SealingPlan[] = [];
  heads.forEach((head, index) => {
    const start = (head.index ?? 0) + head[0].length;
    const next = heads[index + 1]?.index ?? flat.length;
    const article = flat.slice(start, next).search(/\sArt\.?\s?\d/);
    const end = Math.min(
      next,
      article >= 0 ? start + article : next,
      start + 400,
    );
    const title = flat.slice(start, end).trim().replace(/\.$/, "");
    if (!/selagem/i.test(title)) return;
    const annexLabel = (head[1] ?? "").replace(/\s/g, "");
    if (plans.some((plan) => plan.annexLabel === annexLabel)) return;
    plans.push({
      annexLabel,
      title,
      pdfPage: null,
      modelNames: sealingModelNames(title),
      points: [],
    });
  });
  const points = sealingPoints(text);
  if (points.length === 0) return plans;
  const [first, ...rest] = plans;
  if (!first) {
    return [
      {
        annexLabel: "",
        title: "Plano de selagem",
        pdfPage: null,
        modelNames: [],
        points,
      },
    ];
  }
  return [{ ...first, points }, ...rest];
}
