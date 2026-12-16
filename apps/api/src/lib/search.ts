import type { OrgDb, SearchEntity } from "@calibra-facil/db/for-org";
import { sql, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";

const SEARCH_CANDIDATE_LIMIT = 50_000;
const MIN_CANDIDATE_QUERY_LENGTH = 3;

export type TextSearch =
  | { kind: "candidates"; ids: readonly number[] }
  | { kind: "broad"; pattern: string };

export async function resolveTextSearch(
  o: Pick<OrgDb, "searchCandidates">,
  entity: SearchEntity,
  query: string | undefined,
  limit: number = SEARCH_CANDIDATE_LIMIT,
): Promise<TextSearch | undefined> {
  const text = query?.trim();
  if (!text) return undefined;
  if (text.replaceAll(/[%_]/g, "").length < MIN_CANDIDATE_QUERY_LENGTH) {
    return { kind: "broad", pattern: `%${text}%` };
  }
  const ids = await o.searchCandidates(entity, text, limit);
  return ids === null
    ? { kind: "broad", pattern: `%${text}%` }
    : { kind: "candidates", ids };
}

export function textSearchCondition(
  search: TextSearch | undefined,
  id: PgColumn,
  broad: (pattern: string) => SQL | undefined,
): SQL | undefined {
  if (search === undefined) return undefined;
  if (search.kind === "broad") return broad(search.pattern) ?? sql`false`;
  if (search.ids.length === 0) return sql`false`;
  return sql`${id} = any(${`{${search.ids.join(",")}}`})`;
}
