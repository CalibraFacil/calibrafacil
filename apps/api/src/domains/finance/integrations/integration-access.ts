import type { OrgDb } from "@calibra-facil/db/for-org";
import { orgDb } from "../../../lib/org-db";
import { notFound } from "../../../lib/domain-errors";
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
