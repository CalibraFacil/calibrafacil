import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../../lib/org-db";
import { notFound } from "../../../lib/domain-errors";
import { organizationIntegration } from "@calibra-facil/db/schema";
import type { IntegrationProvider } from "@calibra-facil/shared";
import { and, eq, ne } from "drizzle-orm";
import { getIntegrationRecord } from "./records";

export async function requireLabIntegration(
  organizationId: string,
  integrationId: string,
) {
  const record = await orgDb(organizationId).transaction((o) =>
    getIntegrationRecord(organizationId, integrationId, o),
  );
  if (!record) {
    throw notFound("integration_not_found", "Integração não encontrada");
  }
  return record;
}

export async function requireLabContaAzulIntegration(
  organizationId: string,
  integrationId: string,
  executor?: OrgDb,
) {
  const record = executor
    ? await getIntegrationRecord(organizationId, integrationId, executor)
    : await orgDb(organizationId).transaction((o) =>
        getIntegrationRecord(organizationId, integrationId, o),
      );
  if (!record || record.integration.provider !== "conta_azul") {
    throw notFound(
      "integration_not_found",
      "Integração Conta Azul não encontrada",
    );
  }
  return record;
}

export async function findOtherActiveFinancialErp(
  params: {
    organizationId: string;
    exceptIntegrationId: string | null;
    provider?: IntegrationProvider;
  },
  executor: OrgDb,
) {
  const [other] = await executor
    .select({
      id: organizationIntegration.id,
      name: organizationIntegration.name,
      provider: organizationIntegration.provider,
    })
    .from(organizationIntegration)
    .where(
      and(
        eq(organizationIntegration.organizationId, params.organizationId),
        eq(organizationIntegration.type, "financial_erp"),
        eq(organizationIntegration.status, "ACTIVE"),
        ...(params.provider
          ? [eq(organizationIntegration.provider, params.provider)]
          : []),
        ...(params.exceptIntegrationId
          ? [ne(organizationIntegration.id, params.exceptIntegrationId)]
          : []),
      ),
    )
    .limit(1);
  return other ?? null;
}
