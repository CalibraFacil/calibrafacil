import table from "../data/municipalities.json" with { type: "json" };

export type Municipality = { code: string; state: string; name: string };

function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

const byCode = new Map<string, Municipality>();
const byStateAndName = new Map<string, Municipality[]>();
for (const row of table) {
  const [code, state, name] = row;
  if (
    typeof code !== "string" ||
    typeof state !== "string" ||
    typeof name !== "string"
  ) {
    continue;
  }
  const municipality = { code, state, name };
  byCode.set(code, municipality);
  const key = `${state}|${normalizeName(name)}`;
  byStateAndName.set(key, [...(byStateAndName.get(key) ?? []), municipality]);
}

export function findMunicipalityByCode(code: string): Municipality | null {
  return byCode.get(code) ?? null;
}

export function findMunicipalityByName(
  city: string | null | undefined,
  state: string | null | undefined,
): Municipality | null {
  const uf = (state ?? "").trim().toUpperCase();
  const name = normalizeName(city ?? "");
  if (uf.length !== 2 || !name) return null;
  const matches = byStateAndName.get(`${uf}|${name}`) ?? [];
  return matches.length === 1 ? (matches[0] ?? null) : null;
}
