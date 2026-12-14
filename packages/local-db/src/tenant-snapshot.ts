import { syncBootstrapResponseSchema } from "@calibra-facil/contracts";
import { resolveLabTimeZone } from "@calibra-facil/shared/calendar-date";

import type { LocalDatabase } from "./database";
import type { LocalDatabasePartition } from "./partitions";

type LatestTenantSnapshotRow = {
  organization_id: string;
  active_unit_id: unknown;
  user_id: string;
  snapshot_json: string;
};

function readLatestTenantSnapshotRow(
  database: LocalDatabase,
): LatestTenantSnapshotRow | null {
  return (
    database
      .prepare<[], LatestTenantSnapshotRow>(
        `
SELECT organization_id, active_unit_id, user_id, snapshot_json
FROM tenant_snapshot
ORDER BY pulled_at DESC
LIMIT 1
`,
      )
      .get() ?? null
  );
}

export function hasTenantSnapshot(database: LocalDatabase): boolean {
  return readLatestTenantSnapshotRow(database) !== null;
}

export function readLocalTenantIdentity(
  database: LocalDatabase,
): LocalDatabasePartition | null {
  const row = readLatestTenantSnapshotRow(database);
  if (!row?.user_id || !row.organization_id) return null;

  return { userId: row.user_id, organizationId: row.organization_id };
}

export function readLocalTenantContext(database: LocalDatabase): {
  organizationId: string;
  unitId: number | null;
  userId: string;
} | null {
  const row = readLatestTenantSnapshotRow(database);
  if (
    !row ||
    typeof row.organization_id !== "string" ||
    typeof row.user_id !== "string"
  ) {
    return null;
  }

  return {
    organizationId: row.organization_id,
    unitId:
      typeof row.active_unit_id === "number" &&
      Number.isFinite(row.active_unit_id)
        ? row.active_unit_id
        : null,
    userId: row.user_id,
  };
}

export function getLocalSessionSnapshot(database: LocalDatabase) {
  const row = readLatestTenantSnapshotRow(database);
  if (!row) return null;

  const parsed = parseJson(row.snapshot_json);
  if (!parsed || typeof parsed !== "object") {
    return null;
  }

  const snapshot = syncBootstrapResponseSchema.safeParse(parsed);
  return snapshot.success ? snapshot.data : null;
}

export function readLocalLabTimeZone(database: LocalDatabase): string {
  return resolveLabTimeZone(
    getLocalSessionSnapshot(database)?.organization.timeZone,
  );
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}
