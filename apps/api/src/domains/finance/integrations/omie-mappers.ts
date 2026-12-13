import type {
  FinancialPaymentMethod,
  IntegrationBillingDocumentPayload,
  IntegrationCatalogItemPayload,
  IntegrationCustomerPayload,
  OmieConnectionConfig,
} from "@calibra-facil/shared";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { toRecord } from "@calibra-facil/shared/record";

/**
 * Pure mappings between our integration payloads and Omie's structures (no
 * I/O). Field names are Omie's (geral/clientes, servicos/servico, servicos/os,
 * financas/contareceber); see docs/integrations/omie.md.
 */

// ---------------------------------------------------------------------------
// Integration codes: our ids as Omie's `codigo_*_integracao` (max 60 chars)
// ---------------------------------------------------------------------------

const INTEGRATION_CODE_PREFIX = "cf";

function slugExternalId(externalId: string) {
  return externalId.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/** `customer:12` → `cf-customer-12`; `service:4` → `cf-service-4`. */
export function omieIntegrationCode(externalId: string) {
  const code = `${INTEGRATION_CODE_PREFIX}-${slugExternalId(externalId)}`;
  if (code.length > 60) {
    throw new Error(`Código de integração Omie longo demais: ${externalId}`);
  }
  return code;
}

function billingDocumentId(externalId: string) {
  const match = /^billing_document:(\d+)$/.exec(externalId);
  const id = match?.[1] ? Number(match[1]) : Number.NaN;
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`Documento financeiro inválido para o Omie: ${externalId}`);
  }
  return id;
}

/** The receivable of installment `n` of a billing document: `cf-bd-<id>-<n>`. */
export function omieReceivableCode(documentId: number, installment: number) {
  return `${INTEGRATION_CODE_PREFIX}-bd-${documentId}-${installment}`;
}

/** The service order of a billing document: `cf-bd-<id>`. */
export function omieServiceOrderCode(documentId: number) {
  return `${INTEGRATION_CODE_PREFIX}-bd-${documentId}`;
}

/** The billing document and installment a receivable code names, or null. */
export function parseOmieReceivableCode(code: unknown) {
  if (typeof code !== "string") return null;
  const match = /^cf-bd-(\d+)-(\d+)$/.exec(code.trim());
  if (!match?.[1] || !match[2]) return null;
  const documentId = Number(match[1]);
  const installmentNumber = Number(match[2]);
  if (
    !Number.isSafeInteger(documentId) ||
    documentId <= 0 ||
    !Number.isSafeInteger(installmentNumber) ||
    installmentNumber <= 0
  ) {
    return null;
  }
  return { documentId, installmentNumber };
}

// ---------------------------------------------------------------------------
// Values
// ---------------------------------------------------------------------------

/** A day as Omie writes it: `dd/mm/aaaa` (the lab's calendar day). */
export function toOmieDate(value: Date | string) {
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Data inválida para o Omie: ${String(value)}`);
  }
  const [year, month, day] = calendarDateKey(date).split("-");
  return `${day}/${month}/${year}`;
}

/** `dd/mm/aaaa` (optionally with `hh:mm:ss`) → that day at UTC midnight. */
export function parseOmieDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(value.trim());
  if (!match) return null;
  const date = new Date(
    Date.UTC(Number(match[3]), Number(match[2]) - 1, Number(match[1])),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

function centsToOmieAmount(cents: number) {
  return Math.round(cents) / 100;
}

export function omieAmountToCents(value: unknown): number | null {
  const amount =
    typeof value === "number"
      ? value
      : typeof value === "string" && value.trim()
        ? Number(value)
        : Number.NaN;
  return Number.isFinite(amount) ? Math.round(amount * 100) : null;
}

function digits(value: string | null | undefined) {
  return (value ?? "").replace(/\D/g, "");
}

function text(value: string | null | undefined, max: number) {
  const trimmed = value?.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

/** A Brazilian phone as Omie's DDD + number (country code dropped). */
export function splitBrazilianPhone(phone: string | null | undefined) {
  let value = digits(phone);
  if ((value.length === 12 || value.length === 13) && value.startsWith("55")) {
    value = value.slice(2);
  }
  if (value.length === 10 || value.length === 11) {
    return { ddd: value.slice(0, 2), number: value.slice(2) };
  }
  return value ? { ddd: null, number: value.slice(0, 15) } : null;
}

// ---------------------------------------------------------------------------
// geral/clientes
// ---------------------------------------------------------------------------

export function mapCustomerToOmieCliente(
  payload: IntegrationCustomerPayload,
): Record<string, unknown> {
  const name = text(payload.name, 100);
  if (!name) throw new Error("Nome do cliente é obrigatório para o Omie");

  const cliente: Record<string, unknown> = {
    codigo_cliente_integracao: omieIntegrationCode(payload.externalId),
    razao_social: name.slice(0, 60),
    nome_fantasia: name,
    tags: [{ tag: "CalibraFácil" }],
  };

  const taxId = digits(payload.taxId);
  if (taxId.length === 11 || taxId.length === 14) cliente.cnpj_cpf = taxId;

  const email = text(payload.email, 500);
  if (email) cliente.email = email;

  const phone = splitBrazilianPhone(payload.phone);
  if (phone?.ddd) cliente.telefone1_ddd = phone.ddd;
  if (phone) cliente.telefone1_numero = phone.number;

  const address = payload.addressParts;
  if (address) {
    const street = text(address.street, 60);
    const number = text(address.number, 60);
    const district = text(address.neighbourhood, 60);
    const complement = text(address.complement, 60);
    const city = text(address.city, 40);
    const state = text(address.state, 2)?.toUpperCase();
    const cep = digits(address.cep);
    if (street) cliente.endereco = street;
    if (number) cliente.endereco_numero = number;
    if (district) cliente.bairro = district;
    if (complement) cliente.complemento = complement;
    if (city && state) {
      cliente.cidade = city;
      cliente.estado = state;
    }
    if (cep.length >= 7) cliente.cep = cep;
  } else {
    const street = text(payload.address, 60);
    if (street) cliente.endereco = street;
  }

  return cliente;
}

// ---------------------------------------------------------------------------
// servicos/servico
// ---------------------------------------------------------------------------

export function mapCatalogServiceToOmieServico(
  payload: IntegrationCatalogItemPayload,
  config: Pick<
    OmieConnectionConfig,
    "defaultMunicipalServiceCode" | "defaultLc116Code"
  >,
): Record<string, unknown> {
  if (payload.kind !== "service") {
    throw new Error("O Omie recebe apenas serviços do catálogo");
  }
  const name = text(payload.name, 100);
  if (!name) throw new Error("Descrição do serviço é obrigatória para o Omie");

  const fiscal = toRecord(payload.fiscalMetadata);
  const municipalCode =
    (typeof fiscal.municipalServiceCode === "string" &&
      fiscal.municipalServiceCode) ||
    config.defaultMunicipalServiceCode;
  const lc116Code =
    (typeof fiscal.lc116Code === "string" && fiscal.lc116Code) ||
    config.defaultLc116Code;

  const cabecalho: Record<string, unknown> = {
    cDescricao: name,
    cCodigo: (
      text(payload.code, 20) ?? omieIntegrationCode(payload.externalId)
    ).slice(0, 20),
  };
  if (typeof payload.priceCents === "number" && payload.priceCents >= 0) {
    cabecalho.nPrecoUnit = centsToOmieAmount(payload.priceCents);
  }
  if (municipalCode) cabecalho.cCodServMun = municipalCode.slice(0, 20);
  if (lc116Code) cabecalho.cCodLC116 = lc116Code.slice(0, 10);

  return {
    intEditar: { cCodIntServ: omieIntegrationCode(payload.externalId) },
    cabecalho,
    descricao: { cDescrCompleta: text(payload.description, 2000) ?? name },
  };
}

// ---------------------------------------------------------------------------
// Billing documents: installments
// ---------------------------------------------------------------------------

export type OmieInstallmentInput = {
  installmentNumber: number;
  dueDate: Date;
  amountCents: number;
};

/**
 * The installments a billing document is pushed as: the ones it has, or one
 * for the whole amount due on the document's due date (today without one).
 */
function resolveOmieInstallments(
  payload: IntegrationBillingDocumentPayload,
  installments: readonly OmieInstallmentInput[],
  today: Date = new Date(),
): OmieInstallmentInput[] {
  if (installments.length > 0) {
    return [...installments].sort(
      (left, right) => left.installmentNumber - right.installmentNumber,
    );
  }
  const due = payload.dueDate ? new Date(payload.dueDate) : today;
  return [
    {
      installmentNumber: 1,
      dueDate: Number.isNaN(due.getTime()) ? today : due,
      amountCents: payload.totalCents,
    },
  ];
}

function assertBillable(payload: IntegrationBillingDocumentPayload) {
  if (payload.status === "void") {
    throw new Error("Documento cancelado não é enviado ao Omie");
  }
  if (payload.status === "draft") {
    throw new Error("Emita o documento antes de enviá-lo ao Omie");
  }
  if (payload.totalCents <= 0) {
    throw new Error("Documento sem valor não é enviado ao Omie");
  }
  if (!payload.customerExternalId) {
    throw new Error("Documento sem cliente não é enviado ao Omie");
  }
}

function documentNote(payload: IntegrationBillingDocumentPayload) {
  const lines = payload.items
    .slice(0, 20)
    .map((item) => `- ${item.description}`)
    .join("\n");
  return [`CalibraFácil ${payload.documentNumber ?? payload.externalId}`, lines]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// financas/contareceber
// ---------------------------------------------------------------------------

export function mapBillingDocumentToOmieReceivables(params: {
  payload: IntegrationBillingDocumentPayload;
  installments: readonly OmieInstallmentInput[];
  config: Pick<
    OmieConnectionConfig,
    "defaultCategoryCode" | "defaultAccountId"
  >;
  today?: Date;
}): Array<Record<string, unknown>> {
  const { payload, config } = params;
  assertBillable(payload);
  if (!config.defaultCategoryCode) {
    throw new Error(
      "Escolha a categoria de receita padrão do Omie antes de enviar o faturamento",
    );
  }
  const documentId = billingDocumentId(payload.externalId);
  const resolved = resolveOmieInstallments(
    payload,
    params.installments,
    params.today,
  );
  const total = resolved.length;
  const issueDate = payload.issueDate ? toOmieDate(payload.issueDate) : null;

  return resolved.map((installment) => {
    const dueDate = toOmieDate(installment.dueDate);
    const lancamento: Record<string, unknown> = {
      codigo_lancamento_integracao: omieReceivableCode(
        documentId,
        installment.installmentNumber,
      ),
      codigo_cliente_fornecedor_integracao: omieIntegrationCode(
        // assertBillable: present.
        payload.customerExternalId ?? "",
      ),
      data_vencimento: dueDate,
      data_previsao: dueDate,
      valor_documento: centsToOmieAmount(installment.amountCents),
      codigo_categoria: config.defaultCategoryCode,
      numero_parcela: `${String(installment.installmentNumber).padStart(3, "0")}/${String(total).padStart(3, "0")}`,
      observacao: documentNote(payload),
    };
    const documentNumber = text(payload.documentNumber, 20);
    if (documentNumber) lancamento.numero_documento = documentNumber;
    if (issueDate) lancamento.data_emissao = issueDate;
    if (config.defaultAccountId) {
      lancamento.id_conta_corrente = Number(config.defaultAccountId);
    }
    return lancamento;
  });
}

// ---------------------------------------------------------------------------
// servicos/os
// ---------------------------------------------------------------------------

export function mapBillingDocumentToOmieServiceOrder(params: {
  payload: IntegrationBillingDocumentPayload;
  installments: readonly OmieInstallmentInput[];
  config: Pick<
    OmieConnectionConfig,
    | "defaultCategoryCode"
    | "defaultAccountId"
    | "serviceOrderStage"
    | "defaultMunicipalServiceCode"
    | "defaultLc116Code"
  >;
  /** Catalog items (`service:<id>`) already synced to Omie. */
  syncedServiceExternalIds: ReadonlySet<string>;
  today?: Date;
}): Record<string, unknown> {
  const { payload, config } = params;
  assertBillable(payload);
  const documentId = billingDocumentId(payload.externalId);
  const resolved = resolveOmieInstallments(
    payload,
    params.installments,
    params.today,
  );

  const services = payload.items.map((item, index) => {
    const line: Record<string, unknown> = {
      nSeqItem: index + 1,
      nQtde: item.quantity,
      nValUnit: centsToOmieAmount(item.unitPriceCents),
      cDescServ: item.description.slice(0, 2000),
    };
    const catalogId = item.catalogItemExternalId ?? null;
    if (catalogId && params.syncedServiceExternalIds.has(catalogId)) {
      line.cCodIntServico = omieIntegrationCode(catalogId);
      return line;
    }
    if (!config.defaultMunicipalServiceCode || !config.defaultLc116Code) {
      throw new Error(
        `Sincronize o serviço da linha "${item.description}" ou configure o código de serviço municipal e o item da LC 116 padrão do Omie`,
      );
    }
    line.cCodServMun = config.defaultMunicipalServiceCode;
    line.cCodServLC116 = config.defaultLc116Code;
    return line;
  });
  if (services.length === 0) {
    throw new Error("Documento sem itens não vira ordem de serviço no Omie");
  }

  const totalCents = resolved.reduce((sum, row) => sum + row.amountCents, 0);
  const firstDue = resolved[0]?.dueDate ?? params.today ?? new Date();
  const informacoes: Record<string, unknown> = {
    cDadosAdicNF: documentNote(payload).slice(0, 2000),
  };
  if (config.defaultCategoryCode) {
    informacoes.cCodCateg = config.defaultCategoryCode;
  }
  if (config.defaultAccountId) {
    informacoes.nCodCC = Number(config.defaultAccountId);
  }
  const documentNumber = text(payload.documentNumber, 30);
  if (documentNumber) informacoes.cNumPedido = documentNumber;

  return {
    Cabecalho: {
      cCodIntOS: omieServiceOrderCode(documentId),
      cCodIntCli: omieIntegrationCode(payload.customerExternalId ?? ""),
      dDtPrevisao: toOmieDate(firstDue),
      cEtapa: config.serviceOrderStage,
      cCodParc: "999",
      nQtdeParc: resolved.length,
    },
    InformacoesAdicionais: informacoes,
    ServicosPrestados: services,
    Parcelas: resolved.map((installment, index) => ({
      nParcela: index + 1,
      dDtVenc: toOmieDate(installment.dueDate),
      nValor: centsToOmieAmount(installment.amountCents),
      nPercentual:
        totalCents > 0
          ? Math.round((installment.amountCents / totalCents) * 10_000) / 100
          : 0,
    })),
  };
}

// ---------------------------------------------------------------------------
// Receivable status (poll)
// ---------------------------------------------------------------------------

export type OmieMappedReceivableStatus = {
  installmentStatus: "OPEN" | "PAID" | "OVERDUE" | "VOID";
  requiresReview: boolean;
};

/** Omie's `status_titulo` as our installment status. */
export function mapOmieReceivableStatus(
  statusTitulo: unknown,
): OmieMappedReceivableStatus {
  const status =
    typeof statusTitulo === "string" ? statusTitulo.trim().toUpperCase() : "";
  switch (status) {
    case "RECEBIDO":
    case "LIQUIDADO":
      return { installmentStatus: "PAID", requiresReview: false };
    case "CANCELADO":
      return { installmentStatus: "VOID", requiresReview: false };
    case "ATRASADO":
      return { installmentStatus: "OVERDUE", requiresReview: false };
    case "PAGTO PARCIAL":
      return { installmentStatus: "OPEN", requiresReview: true };
    case "A VENCER":
    case "VENCE HOJE":
    case "EM ABERTO":
      return { installmentStatus: "OPEN", requiresReview: false };
    default:
      return { installmentStatus: "OPEN", requiresReview: true };
  }
}

/** A payment method from the receivable's document type (best effort). */
export function mapOmieDocumentTypeToPaymentMethod(
  code: unknown,
): FinancialPaymentMethod {
  const value = typeof code === "string" ? code.trim().toUpperCase() : "";
  switch (value) {
    case "BOL":
    case "BOLETO":
      return "BOLETO";
    case "PIX":
      return "PIX";
    case "DIN":
      return "CASH";
    case "CRC":
    case "CRT":
      return "CREDIT_CARD";
    case "TRA":
    case "TED":
    case "DOC":
    case "TEF":
      return "BANK_TRANSFER";
    default:
      return "OTHER";
  }
}

export type OmieReceivableMatch =
  | {
      kind: "receivable_code";
      documentId: number;
      installmentNumber: number;
    }
  | {
      kind: "service_order";
      serviceOrderId: string;
      installmentNumber: number;
    };

/** `numero_parcela` "002/003" → 2; anything else → 1. */
export function parseOmieInstallmentNumber(value: unknown) {
  if (typeof value !== "string") return 1;
  const match = /^0*(\d+)\s*\//.exec(value.trim());
  const number = match?.[1] ? Number(match[1]) : Number.NaN;
  return Number.isInteger(number) && number > 0 ? number : 1;
}

/**
 * How a listed receivable points back to us: our own integration code (mode
 * receivable) or the Omie service order that generated it (mode OS).
 */
export function matchOmieReceivable(
  receivable: Record<string, unknown>,
): OmieReceivableMatch | null {
  const parsed = parseOmieReceivableCode(
    receivable.codigo_lancamento_integracao,
  );
  if (parsed) return { kind: "receivable_code", ...parsed };

  const osId = receivable.nCodOS;
  const serviceOrderId =
    typeof osId === "number" && osId > 0
      ? String(Math.trunc(osId))
      : typeof osId === "string" &&
          /^\d+$/.test(osId.trim()) &&
          osId.trim() !== "0"
        ? osId.trim()
        : null;
  if (serviceOrderId) {
    return {
      kind: "service_order",
      serviceOrderId,
      installmentNumber: parseOmieInstallmentNumber(receivable.numero_parcela),
    };
  }
  return null;
}
