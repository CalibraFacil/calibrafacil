import type { OrgDb } from "@calibra-facil/db/for-org";
import { syncAppliedEvent } from "@calibra-facil/db/schema";
import { and, eq, sql } from "drizzle-orm";

export async function lockSyncAggregate(
  o: OrgDb,
  organizationId: string,
  event: { entityType: string; entityId: string },
) {
  await o.advisoryXactLock(
    hash32(`${organizationId}\u0000${event.entityType}\u0000${event.entityId}`),
    SYNC_AGGREGATE_LOCK_KEY,
  );
}

const SYNC_AGGREGATE_LOCK_KEY = 7042;

function hash32(value: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash | 0;
}

export async function readSyncAggregateVersion(
  o: OrgDb,
  organizationId: string,
  event: { entityType: string; entityId: string },
): Promise<number> {
  const [row] = await o
    .select({
      version: sql<number | null>`max(${syncAppliedEvent.aggregateVersion})`,
    })
    .from(syncAppliedEvent)
    .where(
      and(
        eq(syncAppliedEvent.organizationId, organizationId),
        eq(syncAppliedEvent.entityType, event.entityType),
        eq(syncAppliedEvent.entityId, event.entityId),
      ),
    );

  return Number(row?.version ?? 0);
}
