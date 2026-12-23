import { and, asc, eq, isNull, or, sql } from "drizzle-orm";
import {
  organization,
  syncChangeLog,
  syncChangeLogPurge,
} from "@calibra-facil/db/schema";
import {
  type CloudSyncEvent,
  type SyncChangePosition,
  type SyncResyncRequiredResponse,
  compareSyncChangePositions,
  formatSyncChangeCursor,
  parseSyncChangeCursor,
  syncChangeCursorBefore,
} from "@calibra-facil/contracts";
import {
  type SyncEntity,
  isSyncEntity,
} from "@calibra-facil/contracts/sync-entities";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../lib/org-db";
import { buildUnitScopeCondition } from "../../lib/units";
import {
  type SyncScope,
  syncEntitySource,
  syncScopeFingerprint,
} from "./entity-sources";

export type ChangeLogPull =
  | {
      kind: "page";
      cursor: string;
      hasMore: boolean;
      events: CloudSyncEvent[];
    }
  | { kind: "resync"; reason: SyncResyncRequiredResponse["reason"] };

type LogEntry = {
  position: SyncChangePosition;
  entityType: SyncEntity;
  entityId: number;
  changedAt: Date;
};

export async function pullChangeLog(input: {
  scope: SyncScope;
  cursor: string | null | undefined;
  limit: number;
}): Promise<ChangeLogPull> {
  const parsed = parseSyncChangeCursor(input.cursor);
  if (parsed.kind === "absent") return { kind: "resync", reason: "no_cursor" };
  if (parsed.kind === "foreign") {
    return { kind: "resync", reason: "cursor_format" };
  }
  const fingerprint = syncScopeFingerprint(input.scope);
  if (parsed.scope !== undefined && parsed.scope !== fingerprint) {
    return { kind: "resync", reason: "scope_changed" };
  }
  const since = parsed.position;
  return orgDb(input.scope.organizationId).transaction((o) =>
    pullChangeLogIn(o, input.scope, since, input.limit),
  );
}

async function pullChangeLogIn(
  o: OrgDb,
  scope: SyncScope,
  since: SyncChangePosition,
  limit: number,
): Promise<ChangeLogPull> {
  const fingerprint = syncScopeFingerprint(scope);
  const [purged] = await o
    .select({
      xid: syncChangeLogPurge.purgedThroughXid,
      seq: syncChangeLogPurge.purgedThroughSeq,
    })
    .from(syncChangeLogPurge);
  if (
    purged &&
    compareSyncChangePositions(since, {
      xid: BigInt(purged.xid),
      seq: purged.seq,
    }) < 0
  ) {
    return { kind: "resync", reason: "cursor_purged" };
  }

  const rows = await o
    .select({
      horizon: sql<string>`pg_snapshot_xmin(pg_current_snapshot())::text`,
      seq: syncChangeLog.seq,
      xid: syncChangeLog.xid,
      entityType: syncChangeLog.entityType,
      entityId: syncChangeLog.entityId,
      changedAt: syncChangeLog.changedAt,
    })
    .from(organization)
    .leftJoin(
      syncChangeLog,
      and(
        eq(syncChangeLog.organizationId, organization.id),
        sql`(${syncChangeLog.xid}, ${syncChangeLog.seq}) > (${since.xid.toString()}::xid8, ${since.seq.toString()}::bigint)`,
        sql`${syncChangeLog.xid} < pg_snapshot_xmin(pg_current_snapshot())`,
        or(
          isNull(syncChangeLog.unitId),
          buildUnitScopeCondition(syncChangeLog.unitId, scope),
        ),
      ),
    )
    .where(eq(organization.id, scope.organizationId))
    .orderBy(asc(syncChangeLog.xid), asc(syncChangeLog.seq))
    .limit(limit + 1);

  const horizonText = rows[0]?.horizon;
  if (horizonText === undefined) {
    return {
      kind: "page",
      cursor: formatSyncChangeCursor(since, fingerprint),
      hasMore: false,
      events: [],
    };
  }
  const horizon: SyncChangePosition = { xid: BigInt(horizonText), seq: 0n };

  const entries: LogEntry[] = rows.flatMap((row) =>
    row.seq === null ||
    row.xid === null ||
    row.entityType === null ||
    row.entityId === null ||
    row.changedAt === null ||
    !isSyncEntity(row.entityType)
      ? []
      : [
          {
            position: { xid: BigInt(row.xid), seq: row.seq },
            entityType: row.entityType,
            entityId: row.entityId,
            changedAt: row.changedAt,
          },
        ],
  );
  const hasMore = entries.length > limit;
  const page = entries.slice(0, limit);

  const events = await resolveEvents(o, scope, page);

  const last = page.at(-1);
  let next: SyncChangePosition;
  if (hasMore && last) {
    next = last.position;
  } else {
    next = compareSyncChangePositions(horizon, since) > 0 ? horizon : since;
  }
  return {
    kind: "page",
    cursor: formatSyncChangeCursor(next, fingerprint),
    hasMore,
    events,
  };
}

async function resolveEvents(
  o: OrgDb,
  scope: SyncScope,
  page: readonly LogEntry[],
): Promise<CloudSyncEvent[]> {
  const first = new Map<string, LogEntry>();
  const idsByType = new Map<SyncEntity, number[]>();
  for (const entry of page) {
    const key = `${entry.entityType}:${entry.entityId}`;
    if (first.has(key)) continue;
    first.set(key, entry);
    const ids = idsByType.get(entry.entityType) ?? [];
    ids.push(entry.entityId);
    idsByType.set(entry.entityType, ids);
  }

  const events: CloudSyncEvent[] = [];
  for (const [entityType, ids] of idsByType) {
    const found = new Map(
      (await syncEntitySource(entityType).byIds(o, scope, ids)).map((row) => [
        row.id,
        row,
      ]),
    );
    for (const id of ids) {
      const entry = first.get(`${entityType}:${id}`);
      if (!entry) continue;
      const row = found.get(id);
      const occurredAt = (row?.changedAt ?? entry.changedAt).toISOString();
      events.push({
        cloudEventId: `cloud:${entityType}:${id}:${occurredAt}`,
        entityType,
        entityId: id,
        operation: row && !row.deleted ? "upsert" : "delete",
        occurredAt,
        payload: row ? row.payload : { id },
        resumeCursor: syncChangeCursorBefore(entry.position),
      });
    }
  }

  const order = (event: CloudSyncEvent) => {
    const entry = first.get(`${event.entityType}:${event.entityId}`);
    return entry ? entry.position : { xid: 0n, seq: 0n };
  };
  return [...events].toSorted((left, right) =>
    compareSyncChangePositions(order(left), order(right)),
  );
}
