import { LocalDatabasePartition } from "@calibra-facil/contracts/desktop";
import {
  SYNC_ENTITIES,
  SYNC_PARTITION_DOMAIN_ENTITIES,
} from "@calibra-facil/contracts/sync-entities";
import { createHash } from "node:crypto";

import type { LocalDatabase } from "./database";

export type { LocalDatabasePartition };

export type LocalDatabaseOwner = LocalDatabasePartition & {
  claimedAt: string;
};

export class LocalDatabaseOwnershipError extends Error {
  constructor(
    readonly expected: LocalDatabasePartition,
    readonly actual: LocalDatabaseOwner | null,
  ) {
    super(
      actual
        ? `Local database belongs to another account or organization (esperado ${expected.userId}/${expected.organizationId}, encontrado ${actual.userId}/${actual.organizationId}).`
        : "Local database has no ownership record and is not empty.",
    );
    this.name = "LocalDatabaseOwnershipError";
  }
}

export function localDatabasePartitionKey(
  partition: LocalDatabasePartition,
): string {
  const normalized = `${partition.userId}\u0000${partition.organizationId}`;

  return createHash("sha256").update(normalized).digest("hex").slice(0, 32);
}

export function localDatabasePartitionPath(
  root: string,
  partition: LocalDatabasePartition,
): string {
  return `${root}/${localDatabasePartitionKey(partition)}/calibra.sqlite`;
}

export function isSameLocalDatabasePartition(
  a: LocalDatabasePartition | null,
  b: LocalDatabasePartition | null,
): boolean {
  if (!a || !b) return false;

  return a.userId === b.userId && a.organizationId === b.organizationId;
}

export function readLocalDatabaseOwner(
  database: LocalDatabase,
): LocalDatabaseOwner | null {
  const row = database
    .prepare<
      [],
      { user_id: string; organization_id: string; claimed_at: string }
    >("SELECT user_id, organization_id, claimed_at FROM local_database_owner WHERE id = 1")
    .get();

  if (!row) return null;

  return {
    userId: row.user_id,
    organizationId: row.organization_id,
    claimedAt: row.claimed_at,
  };
}

export function claimLocalDatabase(
  database: LocalDatabase,
  partition: LocalDatabasePartition,
  claimedAt = new Date().toISOString(),
): LocalDatabaseOwner {
  const existing = readLocalDatabaseOwner(database);

  if (existing) {
    if (!isSameLocalDatabasePartition(existing, partition)) {
      throw new LocalDatabaseOwnershipError(partition, existing);
    }

    return existing;
  }

  database
    .prepare(
      `
INSERT INTO local_database_owner (id, user_id, organization_id, claimed_at)
VALUES (1, @userId, @organizationId, @claimedAt)
`,
    )
    .run({ ...partition, claimedAt });

  return { ...partition, claimedAt };
}

const DOMAIN_TABLES: readonly string[] = [
  ...SYNC_PARTITION_DOMAIN_ENTITIES.map(
    (entity) => SYNC_ENTITIES[entity].mirrorTable,
  ),
  "non_conformances",
  "attachments",
  "certificate_drafts",
  "tenant_snapshot",
  "outbox",
];

export function localDatabaseHasDomainRows(database: LocalDatabase): boolean {
  for (const table of DOMAIN_TABLES) {
    const exists = database
      .prepare<
        [string],
        { name: string }
      >("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?")
      .get(table);

    if (!exists) {
      throw new Error(
        `Local database is missing the expected table "${table}"; ownership safety cannot be evaluated.`,
      );
    }

    const row = database
      .prepare<[], { total: number }>(`SELECT COUNT(*) AS total FROM ${table}`)
      .get();

    if ((row?.total ?? 0) > 0) return true;
  }

  return false;
}

export function assertLocalDatabaseOwner(
  database: LocalDatabase,
  partition: LocalDatabasePartition,
): LocalDatabaseOwner {
  const owner = readLocalDatabaseOwner(database);

  if (owner) {
    if (!isSameLocalDatabasePartition(owner, partition)) {
      throw new LocalDatabaseOwnershipError(partition, owner);
    }

    return owner;
  }

  if (localDatabaseHasDomainRows(database)) {
    throw new LocalDatabaseOwnershipError(partition, null);
  }

  return claimLocalDatabase(database, partition);
}
