import { db } from "@calibra-facil/db";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { assetType } from "@calibra-facil/db/schema";
import { eq, ilike, or } from "drizzle-orm";

export async function listAssetTypes(query: string | undefined) {
  const whereCondition = query
    ? or(
        ilike(assetType.name, `%${query}%`),
        ilike(assetType.slug, `%${query}%`),
        ilike(assetType.description, `%${query}%`),
      )
    : undefined;

  return db
    .select({
      id: assetType.id,
      name: assetType.name,
      slug: assetType.slug,
      description: assetType.description,
      definition: assetType.definition,
      createdAt: assetType.createdAt,
      updatedAt: assetType.updatedAt,
    })
    .from(assetType)
    .where(whereCondition)
    .orderBy(assetType.name);
}

export async function findAssetTypeById(id: number, executor: OrgDb) {
  const [foundType] = await executor
    .select()
    .from(assetType)
    .where(eq(assetType.id, id))
    .limit(1);
  return foundType ?? null;
}
