import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../../lib/org-db";
import { notFound } from "../../../lib/domain-errors";
import { organizationIntegration } from "@calibra-facil/db/schema";
import type { IntegrationProvider } from "@calibra-facil/shared";
import { and, eq, ne } from "drizzle-orm";
import { getIntegrationRecord } from "./records";

/**
 * The laboratory's integration with its connection. Throws 404 when none of
 * this laboratory has the id.
 */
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

/**
 * The laboratory's Conta Azul integration with its connection: the one place
 * that refuses an id that names no integration of theirs, or one of another
 * provider, with the one failure (404 `integration_not_found`). `executor` is
 * the caller's org-bound handle when it is inside a transaction already.
 */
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

/**
 * Another ACTIVE financial ERP of the laboratory than `exceptIntegrationId`
 * (of `provider` only, when given), or null. Omie is never active next to
 * another financial ERP: the billing export sends a document to "the" active
 * ERP (the most recently updated), so a second one would split the billing.
 */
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
