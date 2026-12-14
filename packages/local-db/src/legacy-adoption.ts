import { existsSync, mkdirSync, renameSync } from "node:fs";
import path from "node:path";

import { openLocalDatabase } from "./database";
import {
  claimLocalDatabase,
  isSameLocalDatabasePartition,
  readLocalDatabaseOwner,
  type LocalDatabasePartition,
} from "./partitions";
import { readLocalTenantIdentity } from "./tenant-snapshot";

export type LegacyAdoptionResult =
  | { adopted: true }
  | {
      adopted: false;
      reason:
        | "no-legacy-database"
        | "partition-already-exists"
        | "legacy-belongs-to-another-account"
        | "legacy-identity-unknown";
    };

export function adoptLegacyLocalDatabase({
  legacyPath,
  partitionPath,
  partition,
}: {
  legacyPath: string;
  partitionPath: string;
  partition: LocalDatabasePartition;
}): LegacyAdoptionResult {
  if (existsSync(partitionPath)) {
    return { adopted: false, reason: "partition-already-exists" };
  }

  if (!existsSync(legacyPath)) {
    return { adopted: false, reason: "no-legacy-database" };
  }

  const legacy = openLocalDatabase({ filePath: legacyPath });
  const owner = readLocalDatabaseOwner(legacy);
  const identity = owner ?? readLocalTenantIdentity(legacy);
  legacy.close();

  if (!identity) {
    return { adopted: false, reason: "legacy-identity-unknown" };
  }

  if (!isSameLocalDatabasePartition(identity, partition)) {
    return { adopted: false, reason: "legacy-belongs-to-another-account" };
  }

  mkdirSync(path.dirname(partitionPath), { recursive: true });

  for (const suffix of ["", "-wal", "-shm"]) {
    const from = `${legacyPath}${suffix}`;
    if (existsSync(from)) renameSync(from, `${partitionPath}${suffix}`);
  }

  const adopted = openLocalDatabase({ filePath: partitionPath });
  claimLocalDatabase(adopted, partition);
  adopted.close();

  return { adopted: true };
}
