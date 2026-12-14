import {
  readLocalTenantContext,
  type LocalDatabase,
} from "@calibra-facil/local-db";
import type { LocalServerConfig } from "./bootstrap";

export function getLocalRequestContext(
  config: LocalServerConfig,
  database: LocalDatabase,
) {
  const snapshot = readLocalTenantContext(database);

  return {
    organizationId: config.organizationId ?? snapshot?.organizationId ?? null,
    unitId: config.unitId ?? snapshot?.unitId ?? null,
    userId: config.userId ?? snapshot?.userId ?? null,
  };
}
