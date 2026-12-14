import { systemDb } from "@calibra-facil/db";
import {
  integrationConnection,
  organizationIntegration,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

export async function listActiveContaAzulConnections() {
  return systemDb
    .select({
      integrationId: organizationIntegration.id,
      organizationId: organizationIntegration.organizationId,
      config: integrationConnection.config,
    })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      eq(integrationConnection.integrationId, organizationIntegration.id),
    )
    .where(
      and(
        eq(organizationIntegration.status, "ACTIVE"),
        eq(organizationIntegration.provider, "conta_azul"),
      ),
    );
}

export async function listActiveOmieConnections() {
  return systemDb
    .select({
      integrationId: organizationIntegration.id,
      organizationId: organizationIntegration.organizationId,
      config: integrationConnection.config,
    })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      eq(integrationConnection.integrationId, organizationIntegration.id),
    )
    .where(
      and(
        eq(organizationIntegration.status, "ACTIVE"),
        eq(organizationIntegration.provider, "omie"),
      ),
    );
}
