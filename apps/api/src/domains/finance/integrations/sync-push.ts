import {
  IntegrationFailureError,
  integrationFailure,
  integrationFailureOf,
  remoteResponseFailure,
} from "@calibra-facil/jobs-core/integration-failure";
import { orgDb } from "../../../lib/org-db";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import {
  normalizeContaAzulConnectionConfig,
  type IntegrationPayablePayload,
  type GenericFinancialErpConnectionConfig,
  type IntegrationBillingDocumentPayload,
  type IntegrationCatalogItemPayload,
  type IntegrationContractPayload,
  type IntegrationCustomerPayload,
  type IntegrationServiceOrderPayload,
  type IntegrationSupplierPayload,
  type IntegrationSyncTarget,
  type IntegrationTransporterPayload,
} from "@calibra-facil/shared";
import type { IntegrationsEnv } from "./integrations-env";
import {
  type GenericConnectionRecord,
  type IntegrationSyncPayload,
} from "./types";
import { createContaAzulAdapterForRecord } from "./conta-azul-auth";
import {
  isBillingDocumentPayload,
  isCatalogItemPayload,
  isContractPayload,
  isCustomerPayload,
  isPayablePayload,
  isServiceOrderPayload,
} from "./payload-guards";
import {
  buildMappedTargetPayload,
  mapServiceOrderToBudgetPayload,
  mapServiceOrderToSalePayload,
} from "./mapping";
import { getExistingLink, upsertLink } from "./sync-state";
import { assertErpCurrency } from "../lab-currency";
import { mappingSendsCurrency } from "@calibra-facil/shared/currency";
import { loadCustomerPayloadByExternalId } from "./payloads-parties";
import { writeIntegrationEvent } from "./records";
import {
  buildAuthHeaders,
  callRemoteJson,
  extractRemoteId,
} from "./remote-http";

function payloadCurrency(payload: IntegrationSyncPayload): string | null {
  return "currency" in payload && typeof payload.currency === "string"
    ? payload.currency
    : null;
}

function assertContaAzulCurrency(payload: IntegrationSyncPayload) {
  assertErpCurrency("A Conta Azul", payloadCurrency(payload));
}

function assertGenericCurrency(
  config: GenericFinancialErpConnectionConfig,
  target: IntegrationSyncTarget,
  payload: IntegrationSyncPayload,
) {
  assertErpCurrency(
    "O conector de ERP",
    payloadCurrency(payload),
    mappingSendsCurrency(config.mappings[target].fields),
  );
}

export async function pushContaAzulTargetRecord(params: {
  record: GenericConnectionRecord;
  target: IntegrationSyncTarget;
  env: IntegrationsEnv;
  payload: IntegrationSyncPayload;
}) {
  assertContaAzulCurrency(params.payload);
  const adapter = await createContaAzulAdapterForRecord({
    record: params.record,
    env: params.env,
  });
  const config = normalizeContaAzulConnectionConfig(
    params.record.connection.config,
  );

  if (params.target === "catalog_item") {
    if (!isCatalogItemPayload(params.payload)) {
      throw new Error("Payload de catálogo inválido para Conta Azul");
    }
    if (params.payload.kind === "service" && !config.enabledTargets.services) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de serviços Conta Azul desativada",
      );
    }
    if (params.payload.kind === "product" && !config.enabledTargets.products) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de produtos Conta Azul desativada",
      );
    }
    if (!adapter.upsertCatalogItem) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a catálogo",
      );
    }
    return adapter.upsertCatalogItem(params.payload);
  }

  if (params.target === "contract") {
    if (!isContractPayload(params.payload)) {
      throw new Error("Payload de contrato inválido para Conta Azul");
    }
    if (!config.enabledTargets.contracts) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de contratos Conta Azul desativada",
      );
    }
    if (!adapter.upsertContract) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a contratos",
      );
    }
    return adapter.upsertContract(params.payload);
  }

  if (params.target === "customer") {
    if (!isCustomerPayload(params.payload)) {
      throw new Error("Payload de cliente inválido para Conta Azul");
    }
    if (!config.enabledTargets.customers) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de clientes Conta Azul desativada",
      );
    }
    return adapter.upsertCustomer(params.payload);
  }

  if (params.target === "supplier") {
    if (
      !("pessoaRole" in params.payload) ||
      params.payload.pessoaRole !== "supplier"
    ) {
      throw new Error("Payload de fornecedor inválido para Conta Azul");
    }
    if (!config.enabledTargets.suppliers) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de fornecedores Conta Azul desativada",
      );
    }
    if (!adapter.upsertSupplier) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a fornecedores",
      );
    }
    return adapter.upsertSupplier(params.payload);
  }

  if (params.target === "transporter") {
    if (
      !("pessoaRole" in params.payload) ||
      params.payload.pessoaRole !== "transporter"
    ) {
      throw new Error("Payload de transportadora inválido para Conta Azul");
    }
    if (!config.enabledTargets.transporters) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de transportadoras Conta Azul desativada",
      );
    }
    if (!adapter.upsertTransporter) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a transportadoras",
      );
    }
    return adapter.upsertTransporter(params.payload);
  }

  if (params.target === "service_order") {
    if (!isServiceOrderPayload(params.payload)) {
      throw new Error("Payload de ordem de serviço inválido para Conta Azul");
    }
    const organizationId = params.record.integration.organizationId;
    const timeZone = await orgDb(organizationId).transaction((o) =>
      readLabTimeZone(o, organizationId),
    );

    if (config.exportMode === "budget_to_sale") {
      if (!config.enabledTargets.budgets) {
        throw new IntegrationFailureError(
          integrationFailure("target_disabled"),
          "Sincronização de orçamentos Conta Azul desativada",
        );
      }
      if (!adapter.exportBudget) {
        throw new IntegrationFailureError(
          integrationFailure("target_unsupported"),
          "Provider Conta Azul sem suporte a orçamentos",
        );
      }
      const budget = await adapter.exportBudget(
        mapServiceOrderToBudgetPayload(params.payload, timeZone),
      );
      await orgDb(params.record.integration.organizationId).transaction((o) =>
        upsertLink(
          {
            integrationId: params.record.integration.id,
            organizationId: params.record.integration.organizationId,
            target: "service_order",
            localEntityId: params.payload.externalId,
            remoteEntityId: budget.remoteEntityId,
            remoteDisplayId: budget.remoteDisplayId ?? budget.remoteEntityId,
            remoteEntityType:
              budget.remoteEntityType ?? "conta_azul_budget_sale",
            metadata: {
              provider: "conta_azul",
              resource: "venda/busca",
              exportMode: config.exportMode,
              aliasForTarget: "budget",
              budgetRemoteId: budget.remoteEntityId,
            },
          },
          o,
        ),
      );
      return budget;
    }

    if (!config.enabledTargets.sales) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de vendas Conta Azul desativada",
      );
    }
    if (!adapter.exportSale) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a vendas",
      );
    }
    const sale = await adapter.exportSale(
      mapServiceOrderToSalePayload(params.payload, timeZone),
    );
    await orgDb(params.record.integration.organizationId).transaction((o) =>
      upsertLink(
        {
          integrationId: params.record.integration.id,
          organizationId: params.record.integration.organizationId,
          target: "service_order",
          localEntityId: params.payload.externalId,
          remoteEntityId: sale.remoteEntityId,
          remoteDisplayId: sale.remoteDisplayId ?? sale.remoteEntityId,
          remoteEntityType: sale.remoteEntityType ?? "conta_azul_sale",
          metadata: {
            provider: "conta_azul",
            resource: "venda",
            exportMode: config.exportMode,
            aliasForTarget: "sale",
            saleRemoteId: sale.remoteEntityId,
          },
        },
        o,
      ),
    );
    return sale;
  }

  if (params.target === "payable") {
    if (!isPayablePayload(params.payload)) {
      throw new Error("Payload de conta a pagar inválido para Conta Azul");
    }
    if (!config.enabledTargets.payables && !config.enabledTargets.expenses) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Sincronização de contas a pagar Conta Azul desativada",
      );
    }
    if (!config.enabledTargets.suppliers) {
      throw new IntegrationFailureError(
        integrationFailure("target_disabled"),
        "Habilite fornecedores da Conta Azul antes de exportar contas a pagar",
      );
    }
    if (!adapter.exportPayable) {
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Provider Conta Azul sem suporte a contas a pagar",
      );
    }
    return adapter.exportPayable(params.payload);
  }

  if (!isBillingDocumentPayload(params.payload)) {
    throw new Error("Payload de faturamento inválido para Conta Azul");
  }
  if (!config.enabledTargets.billingDocuments) {
    throw new IntegrationFailureError(
      integrationFailure("target_disabled"),
      "Sincronização de faturamento Conta Azul desativada",
    );
  }

  try {
    return await adapter.exportBillingDocument(params.payload);
  } catch (error) {
    if (
      integrationFailureOf(error).code !== "customer_not_synced" ||
      !params.payload.customerExternalId
    ) {
      throw error;
    }

    if (!config.enabledTargets.customers) {
      throw error;
    }

    const { customerExternalId } = params.payload;
    const customerPayload = await orgDb(
      params.record.integration.organizationId,
    ).transaction((o) =>
      loadCustomerPayloadByExternalId(
        params.record.integration.organizationId,
        customerExternalId,
        o,
      ),
    );

    if (!customerPayload) {
      throw error;
    }

    await adapter.upsertCustomer(customerPayload);
    await orgDb(params.record.integration.organizationId).transaction((o) =>
      writeIntegrationEvent(
        {
          integrationId: params.record.integration.id,
          organizationId: params.record.integration.organizationId,
          level: "info",
          event: "integration.conta_azul.customer_auto_synced",
          content: {
            key: "customer_sent_before_billing",
            provider: "conta_azul",
          },
          details: {
            customerExternalId: customerPayload.externalId,
            billingDocumentExternalId: params.payload.externalId,
          },
        },
        o,
      ),
    );

    return adapter.exportBillingDocument(params.payload);
  }
}

function getTargetPath(
  config: GenericFinancialErpConnectionConfig,
  target: IntegrationSyncTarget,
) {
  switch (target) {
    case "customer":
      return config.customerPath;
    case "catalog_item":
    case "contract":
    case "supplier":
    case "transporter":
    case "payable":
      throw new IntegrationFailureError(
        integrationFailure("target_unsupported"),
        "Este alvo é suportado apenas pelo provider Conta Azul",
      );
    case "service_order":
      return config.serviceOrderPath;
    case "billing_document":
      return config.billingDocumentPath;
  }
}

export async function pushTargetRecord(params: {
  integrationId: string;
  organizationId: string;
  target: IntegrationSyncTarget;
  config: GenericFinancialErpConnectionConfig;
  secret: string;
  payload:
    | IntegrationCatalogItemPayload
    | IntegrationContractPayload
    | IntegrationCustomerPayload
    | IntegrationSupplierPayload
    | IntegrationTransporterPayload
    | IntegrationPayablePayload
    | IntegrationServiceOrderPayload
    | IntegrationBillingDocumentPayload;
}) {
  assertGenericCurrency(params.config, params.target, params.payload);
  const { mappedPayload, issues } = buildMappedTargetPayload({
    config: params.config,
    target: params.target,
    payload: params.payload,
  });

  if (issues.length > 0) {
    throw new IntegrationFailureError(
      integrationFailure("mapping_invalid"),
      `Payload inválido para ${params.target}: ${issues.join(" ")}`,
    );
  }

  const existing = await orgDb(params.organizationId).transaction((o) =>
    getExistingLink(
      params.organizationId,
      params.integrationId,
      params.target,
      params.payload.externalId,
      o,
    ),
  );
  const targetPath = getTargetPath(params.config, params.target);
  const remoteEntityId = existing?.remoteEntityId ?? null;
  const url = remoteEntityId
    ? `${params.config.baseUrl}${targetPath}/${encodeURIComponent(remoteEntityId)}`
    : `${params.config.baseUrl}${targetPath}`;
  const method = remoteEntityId ? "PUT" : "POST";

  const result = await callRemoteJson(url, {
    method,
    headers: buildAuthHeaders(params.secret),
    body: JSON.stringify(mappedPayload),
  });

  if (!result.ok) {
    throw remoteResponseFailure(result);
  }

  const resolvedRemoteId = extractRemoteId(result.data) ?? remoteEntityId;

  await orgDb(params.organizationId).transaction((o) =>
    upsertLink(
      {
        integrationId: params.integrationId,
        organizationId: params.organizationId,
        target: params.target,
        localEntityId: params.payload.externalId,
        remoteEntityId: resolvedRemoteId,
      },
      o,
    ),
  );

  return {
    remoteEntityId: resolvedRemoteId,
    remoteDisplayId: resolvedRemoteId,
    remoteEntityType: params.target,
  };
}
