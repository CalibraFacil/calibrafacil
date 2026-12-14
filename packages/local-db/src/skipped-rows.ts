import {
  SYNC_ENTITIES,
  type SyncSkippedRowKind,
} from "@calibra-facil/contracts/sync-entities";
import {
  compareSyncChangePositions,
  formatSyncChangeCursor,
  parseSyncChangeCursor,
} from "@calibra-facil/contracts/sync-change-seq";
import type { LocalDatabase } from "./database";

export type SkippedRowKind = SyncSkippedRowKind;

export function recordSkippedRow(
  database: LocalDatabase,
  row: {
    entityType: SkippedRowKind;
    localId: string;
    remoteId: number;
    cloudUpdatedAt: string | null;
    resumeCursor?: string | null;
  },
  skippedAt = new Date().toISOString(),
) {
  const existing = database
    .prepare<
      { entityType: string; localId: string },
      { resume_cursor: string | null }
    >("SELECT resume_cursor FROM sync_skipped_rows WHERE entity_type = @entityType AND local_id = @localId")
    .get({ entityType: row.entityType, localId: row.localId });
  const resumeCursor =
    existing === undefined
      ? (row.resumeCursor ?? null)
      : olderResumeCursor(existing.resume_cursor, row.resumeCursor ?? null);

  database
    .prepare(
      `
INSERT INTO sync_skipped_rows (
  entity_type, local_id, remote_id, cloud_updated_at, skipped_at, resume_cursor
) VALUES (
  @entityType, @localId, @remoteId, @cloudUpdatedAt, @skippedAt, @resumeCursor
)
ON CONFLICT(entity_type, local_id) DO UPDATE SET
  resume_cursor = excluded.resume_cursor,
  cloud_updated_at = CASE
    WHEN sync_skipped_rows.cloud_updated_at IS NULL
      OR excluded.cloud_updated_at IS NULL THEN NULL
    WHEN excluded.cloud_updated_at < sync_skipped_rows.cloud_updated_at
      THEN excluded.cloud_updated_at
    ELSE sync_skipped_rows.cloud_updated_at
  END
`,
    )
    .run({
      entityType: row.entityType,
      localId: row.localId,
      remoteId: row.remoteId,
      cloudUpdatedAt: row.cloudUpdatedAt,
      skippedAt,
      resumeCursor,
    });
}

function olderResumeCursor(left: string | null, right: string | null) {
  if (left === null || right === null) return null;
  const a = parseSyncChangeCursor(left);
  const b = parseSyncChangeCursor(right);
  if (a.kind !== "position" || b.kind !== "position") return null;
  return compareSyncChangePositions(a.position, b.position) <= 0 ? left : right;
}

export function countSkippedRows(database: LocalDatabase) {
  return (
    database
      .prepare<
        [],
        { total: number }
      >("SELECT COUNT(*) AS total FROM sync_skipped_rows")
      .get()?.total ?? 0
  );
}

type SkippedRow = {
  entity_type: SkippedRowKind;
  local_id: string;
  remote_id: number;
  cloud_updated_at: string | null;
  resume_cursor: string | null;
};

export function releaseSettledSkippedRows(database: LocalDatabase): number {
  const rows = database
    .prepare<
      [],
      SkippedRow
    >("SELECT entity_type, local_id, remote_id, cloud_updated_at, resume_cursor FROM sync_skipped_rows")
    .all();
  const settled = rows.filter((row) => !hasUnsettledChanges(database, row));
  if (settled.length === 0) return 0;

  database.transaction(() => {
    for (const row of settled) {
      database
        .prepare(
          "DELETE FROM sync_skipped_rows WHERE entity_type = ? AND local_id = ?",
        )
        .run(row.entity_type, row.local_id);
    }
    rewindPullCursor(database, settled);
  })();

  return settled.length;
}

function hasUnsettledChanges(database: LocalDatabase, row: SkippedRow) {
  const table = SYNC_ENTITIES[row.entity_type].mirrorTable;
  const found = database
    .prepare<{ kind: string; localId: string; remoteId: number }, { one: 1 }>(
      `
SELECT 1 AS one
FROM outbox o
JOIN domain_events e ON e.event_id = o.event_id
WHERE o.status NOT IN ('synced', 'discarded')
  AND e.aggregate_kind = @kind
  AND (
    e.aggregate_id = @localId
    OR e.aggregate_id IN (SELECT id FROM ${table} WHERE remote_id = @remoteId)
  )
LIMIT 1
`,
    )
    .get({
      kind: row.entity_type,
      localId: row.local_id,
      remoteId: row.remote_id,
    });

  return found !== undefined;
}

function rewindPullCursor(database: LocalDatabase, settled: SkippedRow[]) {
  const current = database
    .prepare<
      [],
      { cursor: string | null }
    >("SELECT cursor FROM sync_cursors WHERE scope = 'default'")
    .get();
  if (!current || current.cursor === null) return;

  const position = parseSyncChangeCursor(current.cursor);
  if (position.kind === "position") {
    rewindChangeLogCursor(database, position.position, settled);
    return;
  }

  const cloudUpdatedAts = settled.map((row) => row.cloud_updated_at);

  const times = cloudUpdatedAts.map((value) =>
    value === null ? Number.NaN : Date.parse(value),
  );
  const target = times.some(Number.isNaN)
    ? null
    : new Date(Math.min(...times) - 1).toISOString();

  if (target !== null) {
    const currentMs = cursorTimestampMs(current.cursor);
    if (currentMs !== null && currentMs <= Date.parse(target)) return;
  }

  database
    .prepare("UPDATE sync_cursors SET cursor = @cursor WHERE scope = 'default'")
    .run({ cursor: target });
}

function rewindChangeLogCursor(
  database: LocalDatabase,
  current: { xid: bigint; seq: bigint },
  settled: SkippedRow[],
) {
  const targets = settled.map((row) =>
    row.resume_cursor === null
      ? null
      : parseSyncChangeCursor(row.resume_cursor),
  );
  let target: string | null = null;
  const positions: Array<{ xid: bigint; seq: bigint }> = [];
  for (const parsed of targets) {
    if (parsed === null || parsed.kind !== "position") {
      positions.length = 0;
      break;
    }
    positions.push(parsed.position);
  }
  if (positions.length > 0) {
    const oldest = positions.reduce((left, right) =>
      compareSyncChangePositions(left, right) <= 0 ? left : right,
    );
    if (compareSyncChangePositions(current, oldest) <= 0) return;
    target = formatSyncChangeCursor(oldest);
  }

  database
    .prepare("UPDATE sync_cursors SET cursor = @cursor WHERE scope = 'default'")
    .run({ cursor: target });
}

function cursorTimestampMs(cursor: string): number | null {
  const iso = cursor.startsWith("v2|") ? cursor.split("|")[1] : cursor;
  const ms = Date.parse(iso ?? "");
  return Number.isNaN(ms) ? null : ms;
}
