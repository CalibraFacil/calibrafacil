import type { OrgDb } from "@calibra-facil/db/for-org";
import { asset } from "@calibra-facil/db/schema";
import { ilike, or, type SQL } from "drizzle-orm";
import { resolveTextSearch, textSearchCondition } from "../../lib/search";

export async function assetTextSearch(
  o: OrgDb,
  query: string | undefined,
): Promise<SQL | undefined> {
  return textSearchCondition(
    await resolveTextSearch(o, "asset", query),
    asset.id,
    (pattern) =>
      or(
        ilike(asset.name, pattern),
        ilike(asset.tag, pattern),
        ilike(asset.serialNumber, pattern),
        ilike(asset.manufacturer, pattern),
        ilike(asset.model, pattern),
      ),
  );
}
