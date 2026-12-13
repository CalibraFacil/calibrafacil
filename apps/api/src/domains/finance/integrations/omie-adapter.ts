import {
  normalizeOmieConnectionConfig,
  type FinancialErpAdapter,
  type IntegrationBillingDocumentPayload,
  type IntegrationCatalogItemPayload,
  type IntegrationCustomerPayload,
  type IntegrationObjectLinkTarget,
  type IntegrationValidationResult,
  type OmieConnectionConfig,
  type RemoteEntityRef,
} from "@calibra-facil/shared";
import { isOmieApiError, type OmieClient } from "./omie-client";
import {
  mapBillingDocumentToOmieReceivables,
  mapBillingDocumentToOmieServiceOrder,
  mapCatalogServiceToOmieServico,
  mapCustomerToOmieCliente,
  omieIntegrationCode,
  omieReceivableCode,
  omieServiceOrderCode,
  parseOmieReceivableCode,
  type OmieInstallmentInput,
} from "./omie-mappers";

export type OmieAdapterLinks = {
  getExistingLink(params: {
    target: IntegrationObjectLinkTarget;
    localEntityId: string;
  }): Promise<{
    remoteEntityId: string | null;
    remoteEntityType: string | null;
  } | null>;
  upsertLink(params: {
    target: IntegrationObjectLinkTarget;
    localEntityId: string;
    remoteEntityId: string | null;
    remoteDisplayId?: string | null;
    remoteEntityType?: string | null;
    metadata?: Record<string, unknown> | null;
  }): Promise<void>;
};

/** What a billing push reads from our side besides the payload. */
export type OmieBillingContext = {
  /** The document's installments (empty: one for the whole amount). */
  loadInstallments(
    documentId: number,
  ): Promise<Array<OmieInstallmentInput & { id: number }>>;
  /** Catalog items (`service:<id>`) already linked to Omie. */
  listSyncedServiceExternalIds(): Promise<ReadonlySet<string>>;
};

export type OmieAdapterOptions = {
  integrationId: string;
  organizationId: string;
  config: OmieConnectionConfig;
  client: OmieClient;
  links?: OmieAdapterLinks;
  billing?: OmieBillingContext;
  now?: () => Date;
};

export const OMIE_REMOTE_TYPES = {
  customer: "omie_cliente",
  service: "omie_servico",
  receivable: "omie_conta_receber",
  serviceOrder: "omie_ordem_servico",
} as const;

function documentIdOf(externalId: string) {
  const id = Number(externalId.replace(/^billing_document:/, ""));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * Omie as a `FinancialErpAdapter`: customers (`UpsertCliente`), services
 * (`UpsertCadastroServico`) and billing documents (one `UpsertContaReceber`
 * per installment, or one `IncluirOS` in the service-order mode). Every write
 * is keyed by our integration code, so a repeated push updates instead of
 * duplicating; the links record Omie's own ids.
 */
export class OmieFinancialErpAdapter implements FinancialErpAdapter {
  readonly provider = "omie" as const;
  private readonly config: OmieConnectionConfig;
  private readonly client: OmieClient;
  private readonly links: OmieAdapterLinks | undefined;
  private readonly billing: OmieBillingContext | undefined;
  private readonly now: () => Date;

  constructor(options: OmieAdapterOptions) {
    this.config = normalizeOmieConnectionConfig(options.config);
    this.client = options.client;
    this.links = options.links;
    this.billing = options.billing;
    this.now = options.now ?? (() => new Date());
  }

  async validateConnection(): Promise<IntegrationValidationResult> {
    const page = await this.client.listCompanies();
    const company = page.items[0] ?? null;
    return {
      ok: true,
      provider: this.provider,
      status: "connected",
      message: null,
      details: {
        companyName: company?.name ?? null,
        companyCnpj: company?.cnpj ?? null,
      },
    };
  }

  async upsertCustomer(
    payload: IntegrationCustomerPayload,
  ): Promise<RemoteEntityRef> {
    const result = await this.client.upsertCustomer(
      mapCustomerToOmieCliente(payload),
    );
    const ref: RemoteEntityRef = {
      remoteEntityId: result.id,
      remoteDisplayId: result.id,
      remoteEntityType: OMIE_REMOTE_TYPES.customer,
      metadata: {
        provider: "omie",
        resource: "geral/clientes",
        integrationCode: omieIntegrationCode(payload.externalId),
      },
    };
    await this.links?.upsertLink({
      target: "customer",
      localEntityId: payload.externalId,
      ...ref,
    });
    return ref;
  }

  async upsertCatalogItem(
    payload: IntegrationCatalogItemPayload,
  ): Promise<RemoteEntityRef> {
    const result = await this.client.upsertService(
      mapCatalogServiceToOmieServico(payload, this.config),
    );
    const ref: RemoteEntityRef = {
      remoteEntityId: result.id,
      remoteDisplayId: result.id,
      remoteEntityType: OMIE_REMOTE_TYPES.service,
      metadata: {
        provider: "omie",
        resource: "servicos/servico",
        integrationCode: omieIntegrationCode(payload.externalId),
      },
    };
    await this.links?.upsertLink({
      target: "catalog_item",
      localEntityId: payload.externalId,
      ...ref,
    });
    return ref;
  }

  async exportBillingDocument(
    payload: IntegrationBillingDocumentPayload,
  ): Promise<RemoteEntityRef> {
    const documentId = documentIdOf(payload.externalId);
    if (!documentId) {
      throw new Error(
        `Documento financeiro inválido para o Omie: ${payload.externalId}`,
      );
    }
    const installments =
      (await this.billing?.loadInstallments(documentId)) ?? [];

    return this.config.billingMode === "service_order"
      ? this.exportAsServiceOrder(payload, documentId, installments)
      : this.exportAsReceivables(payload, documentId, installments);
  }

  private async exportAsReceivables(
    payload: IntegrationBillingDocumentPayload,
    documentId: number,
    installments: Array<OmieInstallmentInput & { id: number }>,
  ): Promise<RemoteEntityRef> {
    const lancamentos = mapBillingDocumentToOmieReceivables({
      payload,
      installments,
      config: this.config,
      today: this.now(),
    });

    const pushed: Array<{
      installmentNumber: number;
      code: string;
      remoteId: string | null;
    }> = [];
    for (const [index, lancamento] of lancamentos.entries()) {
      const installmentNumber =
        parseOmieReceivableCode(lancamento.codigo_lancamento_integracao)
          ?.installmentNumber ?? index + 1;
      const code = omieReceivableCode(documentId, installmentNumber);
      const result = await this.client.upsertReceivable(lancamento);
      pushed.push({ installmentNumber, code, remoteId: result.id });

      const local = installments.find(
        (row) => row.installmentNumber === installmentNumber,
      );
      if (local) {
        await this.links?.upsertLink({
          target: "receivable_installment",
          localEntityId: `receivable_installment:${local.id}`,
          remoteEntityId: result.id,
          remoteDisplayId: code,
          remoteEntityType: OMIE_REMOTE_TYPES.receivable,
          metadata: {
            provider: "omie",
            resource: "financas/contareceber",
            integrationCode: code,
            billingDocumentExternalId: payload.externalId,
            installmentNumber,
          },
        });
      }
    }

    const first = pushed[0] ?? null;
    const ref: RemoteEntityRef = {
      remoteEntityId: first?.remoteId ?? first?.code ?? null,
      remoteDisplayId: first?.code ?? null,
      remoteEntityType: OMIE_REMOTE_TYPES.receivable,
      metadata: {
        provider: "omie",
        resource: "financas/contareceber",
        billingMode: "receivable",
        receivables: pushed,
      },
    };
    await this.links?.upsertLink({
      target: "billing_document",
      localEntityId: payload.externalId,
      ...ref,
    });
    return ref;
  }

  private async exportAsServiceOrder(
    payload: IntegrationBillingDocumentPayload,
    documentId: number,
    installments: OmieInstallmentInput[],
  ): Promise<RemoteEntityRef> {
    const existing = await this.links?.getExistingLink({
      target: "billing_document",
      localEntityId: payload.externalId,
    });
    // An OS has no upsert and may already be invoiced: once linked, it is
    // not pushed again (edit it in Omie).
    if (
      existing?.remoteEntityId &&
      existing.remoteEntityType === OMIE_REMOTE_TYPES.serviceOrder
    ) {
      return {
        remoteEntityId: existing.remoteEntityId,
        remoteDisplayId: existing.remoteEntityId,
        remoteEntityType: OMIE_REMOTE_TYPES.serviceOrder,
      };
    }

    const order = mapBillingDocumentToOmieServiceOrder({
      payload,
      installments,
      config: this.config,
      syncedServiceExternalIds:
        (await this.billing?.listSyncedServiceExternalIds()) ?? new Set(),
      today: this.now(),
    });
    const code = omieServiceOrderCode(documentId);

    let created: { id: string | null; number: string | null };
    try {
      created = await this.client.createServiceOrder(order);
    } catch (error) {
      // A previous push created it but its link was not recorded.
      if (!isOmieApiError(error) || error.kind !== "duplicate") throw error;
      created = await this.client.getServiceOrderByIntegrationCode(code);
    }

    const ref: RemoteEntityRef = {
      remoteEntityId: created.id,
      remoteDisplayId: created.number ?? created.id,
      remoteEntityType: OMIE_REMOTE_TYPES.serviceOrder,
      metadata: {
        provider: "omie",
        resource: "servicos/os",
        billingMode: "service_order",
        integrationCode: code,
        stage: this.config.serviceOrderStage,
        serviceOrderNumber: created.number,
      },
    };
    await this.links?.upsertLink({
      target: "billing_document",
      localEntityId: payload.externalId,
      ...ref,
    });
    return ref;
  }
}
