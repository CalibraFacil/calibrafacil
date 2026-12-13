import {
  integrationObjectLink,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import {
  normalizeOmieConnectionConfig,
  type IntegrationCatalogItemPayload,
  type IntegrationSyncTarget,
  type RemoteEntityRef,
} from "@calibra-facil/shared";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import type { IntegrationsEnv } from "./integrations-env";
import { OmieFinancialErpAdapter } from "./omie-adapter";
import { isOmieApiError, type OmieClient } from "./omie-client";
import {
  createOmieClientForRecord,
  markOmieActionRequired,
} from "./omie-connection";
import {
  isBillingDocumentPayload,
  isCatalogItemPayload,
  isCustomerPayload,
} from "./payload-guards";
import { loadCustomerPayloadByExternalId } from "./payloads-parties";
import { writeIntegrationEvent } from "./records";
import { getExistingLink, upsertLink } from "./sync-state";
import { assertErpCurrency } from "../lab-currency";
import type { GenericConnectionRecord, IntegrationSyncPayload } from "./types";

/**
 * The Omie adapter of an integration record, wired to our side: links in
 * `integration_object_link`, the document's installments and the services
 * already synced. Every statement is a short org-bound transaction; no
 * transaction is held across an Omie call.
 */
export function createOmieAdapterForRecord(params: {
  record: GenericConnectionRecord;
  env: IntegrationsEnv;
  client?: OmieClient;
}) {
  const { record } = params;
  const organizationId = record.integration.organizationId;
  const integrationId = record.integration.id;
  const lab = orgDb(organizationId);

  return new OmieFinancialErpAdapter({
    integrationId,
    organizationId,
    config: normalizeOmieConnectionConfig(record.connection.config),
    client:
      params.client ?? createOmieClientForRecord({ record, env: params.env }),
    links: {
      getExistingLink: async ({ target, localEntityId }) => {
        const link = await lab.transaction((o) =>
          getExistingLink(
            organizationId,
            integrationId,
            target,
            localEntityId,
            o,
          ),
        );
        return link
          ? {
              remoteEntityId: link.remoteEntityId,
              remoteEntityType: link.remoteEntityType,
            }
          : null;
      },
      upsertLink: async (link) => {
        await lab.transaction((o) =>
          upsertLink({ integrationId, organizationId, ...link }, o),
        );
      },
    },
    billing: {
      loadInstallments: (documentId) =>
        lab.transaction((o) =>
          o
            .select({
              id: receivableInstallment.id,
              installmentNumber: receivableInstallment.installmentNumber,
              dueDate: receivableInstallment.dueDate,
              amountCents: receivableInstallment.amountCents,
            })
            .from(receivableInstallment)
            .where(
              and(
                eq(receivableInstallment.documentId, documentId),
                eq(receivableInstallment.organizationId, organizationId),
              ),
            )
            .orderBy(asc(receivableInstallment.installmentNumber)),
        ),
      listSyncedServiceExternalIds: async () => {
        const rows = await lab.transaction((o) =>
          o
            .select({ localEntityId: integrationObjectLink.localEntityId })
            .from(integrationObjectLink)
            .where(
              and(
                eq(integrationObjectLink.integrationId, integrationId),
                eq(integrationObjectLink.organizationId, organizationId),
                eq(integrationObjectLink.target, "catalog_item"),
                isNotNull(integrationObjectLink.remoteEntityId),
              ),
            ),
        );
        return new Set(rows.map((row) => row.localEntityId));
      },
    },
  });
}

/** Only services go to Omie; materials stay out of a catalog run. */
export function filterOmieCatalogPayloads(
  payloads: readonly IntegrationCatalogItemPayload[],
) {
  return payloads.filter((payload) => payload.kind === "service");
}

async function ensureCustomerSynced(params: {
  record: GenericConnectionRecord;
  adapter: OmieFinancialErpAdapter;
  customerExternalId: string;
  billingDocumentExternalId: string;
}) {
  const organizationId = params.record.integration.organizationId;
  const lab = orgDb(organizationId);
  const link = await lab.transaction((o) =>
    getExistingLink(
      organizationId,
      params.record.integration.id,
      "customer",
      params.customerExternalId,
      o,
    ),
  );
  if (link?.remoteEntityId) return;

  const customer = await lab.transaction((o) =>
    loadCustomerPayloadByExternalId(
      organizationId,
      params.customerExternalId,
      o,
    ),
  );
  if (!customer) {
    throw new Error(
      `Cliente ${params.customerExternalId} não encontrado para enviar ao Omie`,
    );
  }
  await params.adapter.upsertCustomer(customer);
  await lab.transaction((o) =>
    writeIntegrationEvent(
      {
        integrationId: params.record.integration.id,
        organizationId,
        level: "info",
        event: "integration.omie.customer_auto_synced",
        message: "Cliente enviado ao Omie antes do faturamento",
        details: {
          customerExternalId: params.customerExternalId,
          billingDocumentExternalId: params.billingDocumentExternalId,
        },
      },
      o,
    ),
  );
}

async function pushWithAdapter(params: {
  record: GenericConnectionRecord;
  target: IntegrationSyncTarget;
  adapter: OmieFinancialErpAdapter;
  payload: IntegrationSyncPayload;
}): Promise<RemoteEntityRef> {
  const config = normalizeOmieConnectionConfig(params.record.connection.config);
  const { adapter, payload } = params;

  if (params.target === "customer") {
    if (!isCustomerPayload(payload)) {
      throw new Error("Payload de cliente inválido para o Omie");
    }
    if (!config.enabledTargets.customers) {
      throw new Error("Sincronização de clientes com o Omie desativada");
    }
    return adapter.upsertCustomer(payload);
  }

  if (params.target === "catalog_item") {
    if (!isCatalogItemPayload(payload)) {
      throw new Error("Payload de catálogo inválido para o Omie");
    }
    if (payload.kind !== "service") {
      throw new Error("Materiais não são enviados ao Omie, só serviços");
    }
    if (!config.enabledTargets.services) {
      throw new Error("Sincronização de serviços com o Omie desativada");
    }
    return adapter.upsertCatalogItem(payload);
  }

  if (params.target === "billing_document") {
    if (!isBillingDocumentPayload(payload)) {
      throw new Error("Payload de faturamento inválido para o Omie");
    }
    if (!config.enabledTargets.billingDocuments) {
      throw new Error("Envio de faturamento ao Omie desativado");
    }
    if (payload.customerExternalId) {
      await ensureCustomerSynced({
        record: params.record,
        adapter,
        customerExternalId: payload.customerExternalId,
        billingDocumentExternalId: payload.externalId,
      });
    }
    return adapter.exportBillingDocument(payload);
  }

  throw new Error(`O Omie não sincroniza o alvo ${params.target}`);
}

/**
 * Omie books every amount in reais and its API takes no currency: a service,
 * a billing document (its receivables or its OS) or any other record in
 * another currency is refused before a client is built or a call is made, so
 * 1.234,56 CAD never lands there as R$ 1.234,56. A customer carries no
 * amount and always goes.
 */
function assertOmieCurrency(payload: IntegrationSyncPayload) {
  assertErpCurrency(
    "O Omie",
    "currency" in payload && typeof payload.currency === "string"
      ? payload.currency
      : null,
  );
}

/**
 * Pushes one record to Omie the way a sync run, the document's "send to ERP"
 * and the automatic send after approval do. Omie refusing the credentials
 * moves the integration to ACTION_REQUIRED before the error goes up.
 */
export async function pushOmieTargetRecord(params: {
  record: GenericConnectionRecord;
  target: IntegrationSyncTarget;
  env: IntegrationsEnv;
  payload: IntegrationSyncPayload;
  client?: OmieClient;
}): Promise<RemoteEntityRef> {
  assertOmieCurrency(params.payload);
  const adapter = createOmieAdapterForRecord(params);
  try {
    return await pushWithAdapter({ ...params, adapter });
  } catch (error) {
    if (isOmieApiError(error) && error.kind === "auth") {
      await orgDb(params.record.integration.organizationId).transaction((o) =>
        markOmieActionRequired(
          {
            integrationId: params.record.integration.id,
            organizationId: params.record.integration.organizationId,
            message:
              "O Omie recusou a app key / app secret. Atualize as credenciais em Configurações → Integrações.",
          },
          o,
        ),
      );
    }
    throw error;
  }
}
