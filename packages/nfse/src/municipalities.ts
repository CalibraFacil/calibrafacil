/**
 * The IBGE municipality table of the national layout (Anexo A): the codes the
 * DPS carries for the emitter, the place of service and the customer's
 * address.
 */
import table from "../data/municipalities.json" with { type: "json" };

export type Municipality = { code: string; state: string; name: string };

/** Lower case, no accents, no punctuation: how two spellings of a city compare. */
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

/**
 * The municipality a typed city and state name: an exact match of the name
 * (ignoring case, accents and punctuation) inside the state. Null when the
 * city is not found, the state is missing, or the name is ambiguous. It never
 * picks the nearest spelling.
 */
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
