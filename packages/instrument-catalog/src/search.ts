import { catalogKey, compactKey, foldCatalogText } from "./keys";

export type SearchBrand = {
  id: string;
  name: string;
  aliases: readonly string[];
  manufacturer: string | null;
  manufacturerAliases: readonly string[];
  assetTypes: readonly string[];
};

export type SearchModel = {
  id: string;
  brandId: string;
  name: string;
  family: boolean;
  pattern: string | null;
  aliases: readonly string[];
  assetTypes: readonly string[];
  uses: number;
  approvals: readonly { number: number; year: number }[];
};

export type ModelMatch =
  | "exact"
  | "family"
  | "approval"
  | "start"
  | "typo"
  | "inside"
  | "brand_only";

export type SearchHit = {
  kind: "model" | "brand";
  id: string;
  brandId: string;
  score: number;
  match: ModelMatch;
  brandApprox: boolean;
  approvalMatched: boolean;
  typedModel?: string;
};

export type SearchIndex = {
  brands: readonly IndexedBrand[];
  brandById: ReadonlyMap<string, IndexedBrand>;
  models: readonly IndexedModel[];
};

type IndexedBrand = {
  brand: SearchBrand;
  wholes: readonly string[];
  words: readonly string[];
  sounds: readonly string[];
  makerWords: readonly string[];
};

type IndexedModel = {
  model: SearchModel;
  compacts: readonly string[];
  matcher: RegExp | null;
  approvals: ReadonlySet<string>;
};

const NOISE = new Set([
  "a",
  "aprovacao",
  "balanca",
  "balancas",
  "classe",
  "com",
  "da",
  "das",
  "de",
  "digital",
  "dimel",
  "do",
  "dos",
  "e",
  "eletronica",
  "eletronico",
  "fabricante",
  "familia",
  "inmetro",
  "marca",
  "mod",
  "modelo",
  "modelos",
  "n",
  "no",
  "numero",
  "o",
  "ou",
  "port",
  "portaria",
  "serie",
  "tipo",
]);

const GENERIC_COMPANY_WORDS = new Set([
  "and",
  "automacao",
  "balanca",
  "balancas",
  "brasil",
  "co",
  "com",
  "comercio",
  "da",
  "de",
  "do",
  "dos",
  "e",
  "eireli",
  "eletronica",
  "eletronicos",
  "engineering",
  "equipamentos",
  "group",
  "inc",
  "industria",
  "instrumentos",
  "ltda",
  "me",
  "pesagem",
  "sa",
  "sistemas",
  "tecnologia",
]);

export function soundKey(word: string): string {
  return foldCatalogText(word)
    .replace(/[^a-z]/g, "")
    .replaceAll("ph", "f")
    .replaceAll("y", "i")
    .replaceAll("w", "v")
    .replaceAll("k", "c")
    .replaceAll("qu", "c")
    .replace(/ch|sh/g, "x")
    .replace(/c(?=[ei])/g, "s")
    .replace(/g(?=[ei])/g, "j")
    .replaceAll("z", "s")
    .replaceAll("h", "")
    .replace(/(.)\1+/g, "$1");
}

export function editDistance(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previousRow = Array.from({ length: b.length + 1 }, (_, j) => j);
  let beforePrevious = previousRow.map(() => 0);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let rowBest = i;
    for (let j = 1; j <= b.length; j += 1) {
      const substitution = a[i - 1] === b[j - 1] ? 0 : 1;
      let value = Math.min(
        (previousRow[j] ?? 0) + 1,
        (row[j - 1] ?? 0) + 1,
        (previousRow[j - 1] ?? 0) + substitution,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (beforePrevious[j - 2] ?? 0) + 1);
      }
      row.push(value);
      rowBest = Math.min(rowBest, value);
    }
    if (rowBest > limit) return limit + 1;
    beforePrevious = previousRow;
    previousRow = row;
  }
  return previousRow[b.length] ?? limit + 1;
}

function typosAllowed(length: number): number {
  if (length < 4) return 0;
  return length < 8 ? 1 : 2;
}

function digitsOf(text: string): string {
  return text.replace(/\D/g, "");
}

function wordsOf(names: readonly string[]): string[] {
  return [
    ...new Set(names.flatMap((name) => catalogKey(name).split(" "))),
  ].filter((word) => word.length >= 2 && !GENERIC_COMPANY_WORDS.has(word));
}

export function buildSearchIndex(
  brands: readonly SearchBrand[],
  models: readonly SearchModel[],
): SearchIndex {
  const indexedBrands = brands.map((brand): IndexedBrand => {
    const names = [brand.name, ...brand.aliases];
    const words = wordsOf(names);
    const makers = brand.manufacturer
      ? [brand.manufacturer, ...brand.manufacturerAliases]
      : [];
    return {
      brand,
      wholes: [...new Set(names.map(compactKey).filter(Boolean))],
      words,
      sounds: [
        ...new Set(words.map(soundKey).filter((key) => key.length >= 3)),
      ],
      makerWords: wordsOf(makers),
    };
  });
  const indexedModels = models.map(
    (model): IndexedModel => ({
      model,
      compacts: [...new Set([model.name, ...model.aliases].map(compactKey))],
      matcher: model.pattern ? new RegExp(model.pattern) : null,
      approvals: new Set(
        model.approvals.map(
          (approval) => `${approval.number}/${approval.year}`,
        ),
      ),
    }),
  );
  return {
    brands: indexedBrands,
    brandById: new Map(indexedBrands.map((entry) => [entry.brand.id, entry])),
    models: indexedModels,
  };
}

type Token = { raw: string; key: string };

const ACT_IN_QUERY = /(?<![\w/])0*(\d{1,4})\s*\/\s*(\d{4}|\d{2})(?![\w/])/g;

function readQuery(query: string): {
  tokens: Token[];
  acts: { number: number; year: number }[];
} {
  const acts: { number: number; year: number }[] = [];
  for (const match of query.matchAll(ACT_IN_QUERY)) {
    const yearText = match[2] ?? "";
    const yearValue = Number(yearText);
    const year =
      yearText.length === 4
        ? yearValue
        : yearValue >= 70
          ? 1900 + yearValue
          : 2000 + yearValue;
    acts.push({ number: Number(match[1]), year });
  }
  const tokens: Token[] = [];
  for (const match of query.matchAll(/[\p{L}\p{N}]+/gu)) {
    const key = foldCatalogText(match[0]).replace(/[^a-z0-9]/g, "");
    if (key === "" || NOISE.has(key) || /^\d{7,}$/.test(key)) continue;
    tokens.push({ raw: match[0], key });
  }
  return { tokens: tokens.slice(0, 10), acts };
}

type BrandMatch = {
  entry: IndexedBrand;
  used: Set<number>;
  approx: boolean;
  whole: boolean;
};

function matchBrand(entry: IndexedBrand, tokens: readonly Token[]) {
  for (let start = 0; start < tokens.length; start += 1) {
    let run = "";
    for (let end = start; end < Math.min(tokens.length, start + 4); end += 1) {
      run += tokens[end]?.key ?? "";
      if (entry.wholes.includes(run)) {
        const used = new Set<number>();
        for (let index = start; index <= end; index += 1) used.add(index);
        return { used, approx: false, whole: true };
      }
    }
  }
  const used = new Set<number>();
  let approx = false;
  tokens.forEach((token, index) => {
    if (/\d/.test(token.key)) return;
    if (entry.words.includes(token.key)) {
      used.add(index);
      return;
    }
    if (
      token.key.length >= 3 &&
      entry.wholes.some((whole) => whole.startsWith(token.key))
    ) {
      used.add(index);
      return;
    }
    const allowed = typosAllowed(token.key.length);
    const near =
      (allowed > 0 &&
        entry.words.some(
          (word) => editDistance(word, token.key, allowed) <= allowed,
        )) ||
      (token.key.length >= 4 && entry.sounds.includes(soundKey(token.key)));
    if (near) {
      used.add(index);
      approx = true;
    }
  });
  return used.size > 0 ? { used, approx, whole: false } : null;
}

type ModelScore = {
  score: number;
  match: ModelMatch;
  typedModel?: string;
};

function scoreModel(
  entry: IndexedModel,
  typed: string,
  typedRaw: string,
): ModelScore | null {
  if (typed === "") return null;
  if (entry.compacts.includes(typed)) return { score: 100, match: "exact" };
  if (entry.matcher?.test(typed)) {
    const ownName = entry.compacts[0] ?? "";
    const isOwnStart = ownName.startsWith(typed);
    if (!isOwnStart) {
      return { score: 85, match: "family", typedModel: typedRaw };
    }
  }
  if (
    typed.length >= 2 &&
    entry.compacts.some((name) => name.startsWith(typed))
  ) {
    return { score: 70, match: "start" };
  }
  const allowed = typosAllowed(typed.length);
  if (
    allowed > 0 &&
    entry.compacts.some(
      (name) =>
        digitsOf(name) === digitsOf(typed) &&
        editDistance(name, typed, allowed) <= allowed,
    )
  ) {
    return { score: 50, match: "typo" };
  }
  if (
    typed.length >= 3 &&
    entry.compacts.some((name) => name.includes(typed))
  ) {
    return { score: 40, match: "inside" };
  }
  return null;
}

export type SearchOptions = {
  assetType?: string | null;
  limit?: number;
};

function forType(assetTypes: readonly string[], assetType: string | null) {
  return assetType === null || assetTypes.includes(assetType);
}

export function searchCatalogIndex(
  index: SearchIndex,
  query: string,
  options: SearchOptions = {},
): SearchHit[] {
  const assetType = options.assetType ?? null;
  const limit = options.limit ?? 12;
  const { tokens, acts } = readQuery(query);
  const actKeys = new Set(acts.map((act) => `${act.number}/${act.year}`));
  const actDigits = new Set(
    acts.flatMap((act) => [
      String(act.number),
      String(act.year),
      String(act.year).slice(2),
    ]),
  );
  const modelTokens = (exclude: ReadonlySet<number>) =>
    tokens.filter(
      (token, position) =>
        !exclude.has(position) &&
        !(acts.length > 0 && actDigits.has(token.key)),
    );

  const brandMatches = new Map<string, BrandMatch>();
  for (const entry of index.brands) {
    if (!forType(entry.brand.assetTypes, assetType)) continue;
    const found = matchBrand(entry, tokens);
    if (found) brandMatches.set(entry.brand.id, { entry, ...found });
  }
  const exactBrands = [...brandMatches.values()].filter(
    (match) => !match.approx,
  );
  const brandsTyped =
    exactBrands.length > 0 ? exactBrands : [...brandMatches.values()];

  const hits: SearchHit[] = [];
  const consider = (
    entry: IndexedModel,
    brand: BrandMatch | null,
  ): SearchHit | null => {
    const rest = modelTokens(brand?.used ?? new Set());
    const typed = rest.map((token) => token.key).join("");
    const typedRaw = rest.map((token) => token.raw).join(" ");
    const approvalMatched = [...actKeys].some((key) =>
      entry.approvals.has(key),
    );
    const scored = scoreModel(entry, typed, typedRaw);
    if (!scored && !approvalMatched && !(brand && typed === "")) return null;
    const base = scored ?? {
      score: approvalMatched ? 60 : 10,
      match: approvalMatched ? ("approval" as const) : ("brand_only" as const),
    };
    const brandBonus = brand ? (brand.approx ? 15 : brand.whole ? 30 : 25) : 0;
    return {
      kind: "model",
      id: entry.model.id,
      brandId: entry.model.brandId,
      score:
        base.score +
        brandBonus +
        (approvalMatched ? 40 : 0) +
        Math.min(entry.model.uses, 20),
      match: base.match,
      brandApprox: brand?.approx ?? false,
      approvalMatched,
      ...(base.typedModel ? { typedModel: base.typedModel } : {}),
    };
  };

  const brandIds = new Set(brandsTyped.map((match) => match.entry.brand.id));
  for (const entry of index.models) {
    if (!forType(entry.model.assetTypes, assetType)) continue;
    const brand = brandMatches.get(entry.model.brandId) ?? null;
    if (brandIds.size > 0 && !brandIds.has(entry.model.brandId)) continue;
    const hit = consider(entry, brand);
    if (hit) hits.push(hit);
  }
  if (hits.length === 0 && brandIds.size > 0) {
    for (const entry of index.models) {
      if (!forType(entry.model.assetTypes, assetType)) continue;
      const hit = consider(entry, null);
      if (hit) hits.push(hit);
    }
  }
  for (const match of brandsTyped) {
    const rest = modelTokens(match.used);
    hits.push({
      kind: "brand",
      id: match.entry.brand.id,
      brandId: match.entry.brand.id,
      score:
        rest.length === 0 ? (match.approx ? 45 : match.whole ? 60 : 50) : 5,
      match: "brand_only",
      brandApprox: match.approx,
      approvalMatched: false,
    });
  }
  const brandName = (hit: SearchHit) =>
    catalogKey(index.brandById.get(hit.brandId)?.brand.name ?? "");
  return [...hits]
    .sort(
      (a, b) =>
        b.score - a.score ||
        brandName(a).localeCompare(brandName(b)) ||
        a.id.localeCompare(b.id),
    )
    .slice(0, limit);
}
