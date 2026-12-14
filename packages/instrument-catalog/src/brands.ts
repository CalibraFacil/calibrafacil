import { compactKey } from "./keys";

export type CanonicalBrand = {
  name: string;
  aliases: readonly string[];
  manufacturer: string | null;
  country: string | null;
};

const BRASIL = "Brasil";

export const CANONICAL_BRANDS: readonly CanonicalBrand[] = [
  {
    name: "Prix",
    aliases: [
      "Toledo",
      "Toledo do Brasil",
      "Toledo ou Prix",
      "Prix Toledo",
      "Toledo Prix",
    ],
    manufacturer: "Toledo do Brasil Indústria de Balanças Ltda",
    country: BRASIL,
  },
  {
    name: "Mettler Toledo",
    aliases: [
      "Mettler-Toledo",
      "Mettler",
      "Metller Toledo",
      "Metter Toledo",
      "Mettler Toledo LLC",
      "Mettler Toledo Brasil",
    ],
    manufacturer: "Mettler-Toledo Indústria e Comércio Ltda",
    country: "Suíça",
  },
  {
    name: "Filizola",
    aliases: [
      "Oswaldo Filizola",
      "Osvaldo Filizola",
      "Indústrias Filizola",
      "Técnica Industrial Oswaldo Filizola",
    ],
    manufacturer: "Técnica Industrial Oswaldo Filizola Ltda",
    country: BRASIL,
  },
  {
    name: "Digi-Tron",
    aliases: ["Digitron", "Digi Tron"],
    manufacturer: "Digi-Tron Instrumentos de Pesagem Ltda",
    country: BRASIL,
  },
  {
    name: "Digi",
    aliases: ["Digi Teraoka", "Teraoka"],
    manufacturer: null,
    country: null,
  },
  {
    name: "Líder",
    aliases: ["Lider", "Líder Balanças", "Lider Balanças"],
    manufacturer: "Líder Balanças",
    country: BRASIL,
  },
  {
    name: "Alfa Instrumentos",
    aliases: ["Alfa"],
    manufacturer: "Alfa Instrumentos Eletrônicos Ltda",
    country: BRASIL,
  },
  {
    name: "Balanças Jundiaí",
    aliases: ["Jundiaí", "BJ", "BJ Jundiaí"],
    manufacturer: null,
    country: BRASIL,
  },
  {
    name: "Weightech",
    aliases: ["Weightech Brasil", "Weigthech", "Weighetch", "Weightec"],
    manufacturer: "Weightech Com. Imp. Exp. Equipamentos de Pesagem Ltda",
    country: BRASIL,
  },
  {
    name: "BEL Engineering",
    aliases: ["BEL", "Bel Equipamentos"],
    manufacturer: "BEL Equipamentos Analíticos Ltda",
    country: "Itália",
  },
  {
    name: "Marte",
    aliases: ["Marte Científica"],
    manufacturer: "Marte Científica & Instrumentação Industrial Ltda",
    country: BRASIL,
  },
  {
    name: "Urano",
    aliases: ["Urano Balanças"],
    manufacturer: "Urano Indústria de Balanças e Equipamentos Eletrônicos Ltda",
    country: BRASIL,
  },
  {
    name: "Ohaus",
    aliases: ["Ohaus Corporation"],
    manufacturer: "Ohaus Instruments",
    country: null,
  },
  {
    name: "Sartorius",
    aliases: [],
    manufacturer: "Sartorius do Brasil Ltda",
    country: "Alemanha",
  },
  {
    name: "Shimadzu",
    aliases: [],
    manufacturer: "Shimadzu do Brasil Comércio Ltda",
    country: "Japão",
  },
  { name: "Balmak", aliases: [], manufacturer: null, country: BRASIL },
  { name: "Welmy", aliases: [], manufacturer: null, country: BRASIL },
  { name: "Ramuza", aliases: [], manufacturer: null, country: BRASIL },
  {
    name: "Saturno",
    aliases: ["Balanças Saturno"],
    manufacturer: null,
    country: BRASIL,
  },
  {
    name: "Balanças Trentin",
    aliases: ["Trentin", "Trentini"],
    manufacturer: null,
    country: BRASIL,
  },
  {
    name: "KN Waagen",
    aliases: ["Knwaagen", "KN-Waagen"],
    manufacturer: null,
    country: BRASIL,
  },
  {
    name: "Diehl Metering",
    aliases: ["Diehl"],
    manufacturer: null,
    country: "Alemanha",
  },
  {
    name: "Saga",
    aliases: ["Saga Medição"],
    manufacturer: null,
    country: BRASIL,
  },
];

const BRAND_BY_KEY = new Map<string, CanonicalBrand>(
  CANONICAL_BRANDS.flatMap((brand) =>
    [brand.name, ...brand.aliases].map((name) => [compactKey(name), brand]),
  ),
);

export function canonicalBrandOf(name: string): CanonicalBrand | null {
  return BRAND_BY_KEY.get(compactKey(name)) ?? null;
}

export function brandKeyOf(name: string): string {
  return compactKey(canonicalBrandOf(name)?.name ?? name);
}

export function displayBrandName(spellings: readonly string[]): string {
  const first = spellings[0] ?? "";
  const canonical = canonicalBrandOf(first);
  if (canonical) return canonical.name;
  const counts = new Map<string, number>();
  for (const spelling of spellings) {
    counts.set(spelling, (counts.get(spelling) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].toSorted((a, b) => b[1] - a[1]);
  const mixedCase = ranked.find(
    ([spelling]) => spelling !== spelling.toUpperCase(),
  );
  return (mixedCase ?? ranked[0])?.[0] ?? first;
}

export function titleCaseBrand(name: string): string {
  if (name !== name.toUpperCase()) return name;
  if (name.replace(/[^A-Za-zÀ-ÿ]/g, "").length <= 4) return name;
  return name.replace(/\p{L}+/gu, (word) =>
    word.length <= 3 ? word : `${word.charAt(0)}${word.slice(1).toLowerCase()}`,
  );
}
