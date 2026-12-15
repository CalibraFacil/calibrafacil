import { defineStatusVocabulary } from "./status-vocabulary";
import { uiText } from "./ui-text";

export const EINVOICE_DELIVERY_PROVIDERS = [
  "billit",
  "storecove",
  "pennylane",
  "afnor_pa",
  "lexware_office",
  "datev",
  "quickbooks_online",
  "xero",
  "fatture_in_cloud",
  "moloni",
  "holded",
  "ksef",
  "sw_sapien",
] as const;
export type EInvoiceDeliveryProvider =
  (typeof EINVOICE_DELIVERY_PROVIDERS)[number];

export const EINVOICE_DELIVERY_CHANNELS = [
  "peppol",
  "fr_platform",
  "lexware_office",
  "datev",
  "quickbooks_online",
  "xero",
  "fatture_in_cloud",
  "moloni",
  "holded",
  "ksef",
  "cfdi",
] as const;
export type EInvoiceDeliveryChannel =
  (typeof EINVOICE_DELIVERY_CHANNELS)[number];

export const EINVOICE_DELIVERY_ENVIRONMENTS = [
  "sandbox",
  "production",
] as const;
export type EInvoiceDeliveryEnvironment =
  (typeof EINVOICE_DELIVERY_ENVIRONMENTS)[number];

const EU_COUNTRIES = [
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "ES",
  "FI",
  "FR",
  "GR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
] as const;

const QUICKBOOKS_COUNTRIES = ["US", "CA", "GB", "IE"] as const;

const XERO_COUNTRIES = ["GB", "IE", "CA", "US"] as const;

export type EInvoiceDeliveryProviderSpec = {
  provider: EInvoiceDeliveryProvider;
  channel: EInvoiceDeliveryChannel;
  name: string;
  countries: readonly string[];
  sendsDocuments: boolean;
  hasSecret: boolean;
  hasSandbox: boolean;
  webhooks: boolean;
  oauth: boolean;
  bookkeeping: boolean;
  legalInvoice: boolean;
};

export const EINVOICE_DELIVERY_PROVIDER_SPECS: Readonly<
  Record<EInvoiceDeliveryProvider, EInvoiceDeliveryProviderSpec>
> = {
  billit: {
    provider: "billit",
    channel: "peppol",
    name: "Billit",
    countries: EU_COUNTRIES,
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: true,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
  storecove: {
    provider: "storecove",
    channel: "peppol",
    name: "Storecove",
    countries: EU_COUNTRIES,
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: true,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
  pennylane: {
    provider: "pennylane",
    channel: "fr_platform",
    name: "Pennylane",
    countries: ["FR"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: false,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
  afnor_pa: {
    provider: "afnor_pa",
    channel: "fr_platform",
    name: "AFNOR XP Z12-013",
    countries: ["FR"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: false,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
  lexware_office: {
    provider: "lexware_office",
    channel: "lexware_office",
    name: "Lexware Office",
    countries: ["DE"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: false,
    oauth: false,
    bookkeeping: true,
    legalInvoice: false,
  },
  datev: {
    provider: "datev",
    channel: "datev",
    name: "DATEV",
    countries: ["DE", "AT"],
    sendsDocuments: false,
    hasSecret: false,
    hasSandbox: false,
    webhooks: false,
    oauth: false,
    bookkeeping: true,
    legalInvoice: false,
  },
  quickbooks_online: {
    provider: "quickbooks_online",
    channel: "quickbooks_online",
    name: "QuickBooks Online",
    countries: QUICKBOOKS_COUNTRIES,
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: true,
    oauth: true,
    bookkeeping: true,
    legalInvoice: false,
  },
  xero: {
    provider: "xero",
    channel: "xero",
    name: "Xero",
    countries: XERO_COUNTRIES,
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: true,
    oauth: true,
    bookkeeping: true,
    legalInvoice: false,
  },
  fatture_in_cloud: {
    provider: "fatture_in_cloud",
    channel: "fatture_in_cloud",
    name: "Fatture in Cloud",
    countries: ["IT"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: true,
    oauth: true,
    bookkeeping: false,
    legalInvoice: true,
  },
  moloni: {
    provider: "moloni",
    channel: "moloni",
    name: "Moloni",
    countries: ["PT"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: false,
    oauth: true,
    bookkeeping: false,
    legalInvoice: true,
  },
  holded: {
    provider: "holded",
    channel: "holded",
    name: "Holded",
    countries: ["ES"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: false,
    webhooks: true,
    oauth: false,
    bookkeeping: false,
    legalInvoice: true,
  },
  ksef: {
    provider: "ksef",
    channel: "ksef",
    name: "KSeF",
    countries: ["PL"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: false,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
  sw_sapien: {
    provider: "sw_sapien",
    channel: "cfdi",
    name: "SW Sapien",
    countries: ["MX"],
    sendsDocuments: true,
    hasSecret: true,
    hasSandbox: true,
    webhooks: false,
    oauth: false,
    bookkeeping: false,
    legalInvoice: false,
  },
};

export const OAUTH_EINVOICE_DELIVERY_PROVIDERS = [
  "quickbooks_online",
  "xero",
  "fatture_in_cloud",
  "moloni",
] as const satisfies readonly EInvoiceDeliveryProvider[];
export type OAuthEInvoiceDeliveryProvider =
  (typeof OAUTH_EINVOICE_DELIVERY_PROVIDERS)[number];

export function isOAuthEInvoiceDeliveryProvider(
  value: unknown,
): value is OAuthEInvoiceDeliveryProvider {
  return OAUTH_EINVOICE_DELIVERY_PROVIDERS.some(
    (provider) => provider === value,
  );
}

export function isBookkeepingChannel(
  channel: EInvoiceDeliveryChannel,
): boolean {
  return EINVOICE_DELIVERY_PROVIDERS.some(
    (provider) =>
      EINVOICE_DELIVERY_PROVIDER_SPECS[provider].channel === channel &&
      EINVOICE_DELIVERY_PROVIDER_SPECS[provider].oauth &&
      EINVOICE_DELIVERY_PROVIDER_SPECS[provider].bookkeeping,
  );
}

export const LEGAL_INVOICE_PROVIDERS = [
  "fatture_in_cloud",
  "moloni",
  "holded",
] as const satisfies readonly EInvoiceDeliveryProvider[];
export type LegalInvoiceProvider = (typeof LEGAL_INVOICE_PROVIDERS)[number];

export function isLegalInvoiceProvider(
  value: unknown,
): value is LegalInvoiceProvider {
  return LEGAL_INVOICE_PROVIDERS.some((provider) => provider === value);
}

export function isLegalInvoiceChannel(
  channel: EInvoiceDeliveryChannel,
): boolean {
  return LEGAL_INVOICE_PROVIDERS.some(
    (provider) =>
      EINVOICE_DELIVERY_PROVIDER_SPECS[provider].channel === channel,
  );
}

export function isConnectFirstProvider(
  provider: EInvoiceDeliveryProvider,
): boolean {
  const spec = EINVOICE_DELIVERY_PROVIDER_SPECS[provider];
  return spec.oauth || spec.legalInvoice;
}

export const CLEARANCE_CHANNELS = [
  "ksef",
  "cfdi",
] as const satisfies readonly EInvoiceDeliveryChannel[];
export type ClearanceChannel = (typeof CLEARANCE_CHANNELS)[number];

export function isClearanceChannel(
  channel: EInvoiceDeliveryChannel,
): channel is ClearanceChannel {
  return CLEARANCE_CHANNELS.some((entry) => entry === channel);
}

export function isEInvoiceDeliveryProvider(
  value: unknown,
): value is EInvoiceDeliveryProvider {
  return EINVOICE_DELIVERY_PROVIDERS.some((provider) => provider === value);
}

export function einvoiceDeliveryChannelOf(
  provider: EInvoiceDeliveryProvider,
): EInvoiceDeliveryChannel {
  return EINVOICE_DELIVERY_PROVIDER_SPECS[provider].channel;
}

export function einvoiceDeliveryProvidersForCountry(
  country: string | null | undefined,
): EInvoiceDeliveryProvider[] {
  if (!country) return [];
  return EINVOICE_DELIVERY_PROVIDERS.filter((provider) =>
    EINVOICE_DELIVERY_PROVIDER_SPECS[provider].countries.includes(country),
  );
}

export function einvoiceDeliveryProviderName(
  provider: EInvoiceDeliveryProvider,
): string {
  return EINVOICE_DELIVERY_PROVIDER_SPECS[provider].name;
}

import {
  EINVOICE_TRANSMISSION_STATUSES,
  type EInvoiceTransmissionStatus,
} from "./einvoice-transmission-statuses";

export { EINVOICE_TRANSMISSION_STATUSES, type EInvoiceTransmissionStatus };

export const EINVOICE_TRANSMISSION_STATUS = defineStatusVocabulary(
  EINVOICE_TRANSMISSION_STATUSES,
  {
    QUEUED: {
      label: uiText("Na fila", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "neutral",
      glyph: "waiting",
    },
    SUBMITTED: {
      label: uiText("Enviada", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "info",
      glyph: "progress",
    },
    DELIVERED: {
      label: uiText("Entregue", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "info",
      glyph: "steady",
    },
    IN_REVIEW: {
      label: uiText("Em análise pelo cliente"),
      tone: "warning",
      glyph: "review",
    },
    ACCEPTED: {
      label: uiText("Aceita pelo cliente"),
      tone: "ok",
      glyph: "done",
    },
    REJECTED: {
      label: uiText("Recusada", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "critical",
      glyph: "refused",
    },
    PAID: {
      label: uiText("Paga", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "ok",
      glyph: "done",
    },
    FAILED: {
      label: uiText("Não enviada", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "critical",
      glyph: "failed",
    },
    CLEARED: {
      label: uiText("Registrada pelo fisco"),
      tone: "ok",
      glyph: "done",
    },
    CANCEL_REQUESTED: {
      label: uiText("Cancelamento pedido"),
      tone: "warning",
      glyph: "waiting",
    },
    CANCELLED: {
      label: uiText("Cancelada", "e-invoice transmission"),
      labelContext: "e-invoice transmission",
      tone: "neutral",
      glyph: "canceled",
    },
  },
);

export const OPEN_EINVOICE_TRANSMISSION_STATUSES = [
  "QUEUED",
  "SUBMITTED",
  "DELIVERED",
  "IN_REVIEW",
  "ACCEPTED",
  "PAID",
  "CLEARED",
  "CANCEL_REQUESTED",
] as const satisfies readonly EInvoiceTransmissionStatus[];

export const POLLED_EINVOICE_TRANSMISSION_STATUSES = [
  "SUBMITTED",
  "DELIVERED",
  "IN_REVIEW",
  "ACCEPTED",
  "CANCEL_REQUESTED",
] as const satisfies readonly EInvoiceTransmissionStatus[];

export function isOpenEInvoiceTransmission(
  status: EInvoiceTransmissionStatus,
): boolean {
  return OPEN_EINVOICE_TRANSMISSION_STATUSES.some((open) => open === status);
}

export const EINVOICE_DELIVERY_ERROR_CODES = [
  "recipient_not_registered",
  "recipient_missing",
  "credentials_rejected",
  "document_rejected",
  "provider_unavailable",
  "rate_limited",
  "network",
  "not_found",
  "configuration",
  "certificate_invalid",
  "cancellation_rejected",
  "unknown",
] as const;
export type EInvoiceDeliveryErrorCode =
  (typeof EINVOICE_DELIVERY_ERROR_CODES)[number];

export const EINVOICE_DELIVERY_ERROR_TEXT = {
  recipient_not_registered: uiText(
    "O cliente não recebe faturas eletrônicas por este canal com o identificador informado.",
  ),
  recipient_missing: uiText(
    "O cliente não tem um identificador que este canal aceite. Informe o número de IVA, o número de empresa ou o endereço eletrônico no cadastro do cliente.",
  ),
  credentials_rejected: uiText(
    "O provedor recusou as credenciais. Troque a chave em Configurações → Integrações.",
  ),
  document_rejected: uiText(
    "O provedor recusou o documento. Corrija o que ele aponta e envie de novo.",
  ),
  provider_unavailable: uiText(
    "O provedor está fora do ar. O CalibraFácil tenta de novo sozinho.",
  ),
  rate_limited: uiText(
    "O provedor pediu para esperar. O CalibraFácil tenta de novo sozinho.",
  ),
  network: uiText(
    "Não foi possível falar com o provedor. O CalibraFácil tenta de novo sozinho.",
  ),
  not_found: uiText("O provedor não encontrou este envio."),
  configuration: uiText(
    "A integração está incompleta. Revise-a em Configurações → Integrações.",
  ),
  certificate_invalid: uiText(
    "O certificado de selo digital (CSD) não serve: está vencido, revogado, não é de selo ou não é do emissor. Envie outro em Configurações → Integrações.",
  ),
  cancellation_rejected: uiText(
    "O cancelamento não foi aceito. Veja o motivo dado pelo fisco ou pelo cliente.",
  ),
  unknown: uiText("O provedor respondeu de um jeito inesperado."),
} as const satisfies Record<EInvoiceDeliveryErrorCode, string>;

export function isRetryableEInvoiceDeliveryError(
  code: EInvoiceDeliveryErrorCode,
): boolean {
  return (
    code === "provider_unavailable" ||
    code === "rate_limited" ||
    code === "network"
  );
}

export const EINVOICE_DELIVERY_MAX_ATTEMPTS = 8;

export function einvoiceRetryDelayMs(attempts: number): number {
  const minutes = Math.min(12 * 60, 5 * 3 ** Math.max(0, attempts - 1));
  return minutes * 60_000;
}

export type BillitConnectionConfig = {
  provider: "billit";
  partyId: string;
};

export type StorecoveConnectionConfig = {
  provider: "storecove";
  legalEntityId: number;
};

export type AfnorAuthMode = "token" | "client_credentials";

export type PennylaneConnectionConfig = {
  provider: "pennylane";
};

export type AfnorPaConnectionConfig = {
  provider: "afnor_pa";
  platformName: string;
  baseUrl: string;
  tokenUrl: string | null;
  authMode: AfnorAuthMode;
};

export type LexwareCategoryConfig = {
  domestic: string;
  reverseCharge: string | null;
  export: string;
  exempt: string | null;
};

export type LexwareConnectionConfig = {
  provider: "lexware_office";
  categories: LexwareCategoryConfig;
  attachEInvoice: boolean;
};

export const DATEV_CHARTS = ["SKR03", "SKR04"] as const;
export type DatevChart = (typeof DATEV_CHARTS)[number];

export type DatevRevenueAccounts = {
  domestic: string;
  reducedRate: string;
  reverseCharge: string;
  export: string;
  exempt: string;
};

export type DatevConnectionConfig = {
  provider: "datev";
  consultantNumber: string;
  clientNumber: string;
  fiscalYearStartMonth: number;
  accountLength: number;
  chart: DatevChart;
  debtorAccount: string;
  revenueAccounts: DatevRevenueAccounts;
  includeEInvoices: boolean;
};

export const QUICKBOOKS_SALES_TAX_MODES = ["automated", "codes"] as const;
export type QuickBooksSalesTaxMode =
  (typeof QUICKBOOKS_SALES_TAX_MODES)[number];

export type QuickBooksConnectionConfig = {
  provider: "quickbooks_online";
  realmId: string;
  companyCountry: string | null;
  itemId: string | null;
  salesTax: QuickBooksSalesTaxMode;
  taxCodes: Record<string, string>;
  attachPdf: boolean;
};

export const XERO_INVOICE_STATUSES = ["AUTHORISED", "DRAFT"] as const;
export type XeroInvoiceStatus = (typeof XERO_INVOICE_STATUSES)[number];

export type XeroTenant = { id: string; name: string };

export type XeroConnectionConfig = {
  provider: "xero";
  tenantId: string;
  tenants: XeroTenant[];
  accountCode: string | null;
  taxTypes: Record<string, string>;
  invoiceStatus: XeroInvoiceStatus;
  attachPdf: boolean;
  allocateCreditNotes: boolean;
};

export type RemoteCompany = { id: string; name: string };

export type FattureInCloudConnectionConfig = {
  provider: "fatture_in_cloud";
  companyId: string;
  companies: RemoteCompany[];
  vatTypes: Record<string, string>;
  paymentMethod: FattureInCloudPaymentMethod;
  sendToSdi: boolean;
  splitPayment: boolean;
  stampDuty: boolean;
  subscriptionId: string | null;
};

export type MoloniConnectionConfig = {
  provider: "moloni";
  companyId: string;
  companies: RemoteCompany[];
  invoiceSetId: string | null;
  creditNoteSetId: string | null;
  productReference: string | null;
  productId: string | null;
  maturityDateId: string | null;
  paymentMethodId: string | null;
  taxes: Record<string, string>;
  exemptions: Record<string, string>;
  closeDocuments: boolean;
};

export type HoldedConnectionConfig = {
  provider: "holded";
  invoiceSeriesId: string | null;
  creditNoteSeriesId: string | null;
  taxes: Record<string, string>;
  approveDocuments: boolean;
  webhookId: string | null;
};

export type LegalInvoiceConnectionConfig =
  | FattureInCloudConnectionConfig
  | MoloniConnectionConfig
  | HoldedConnectionConfig;

export const KSEF_TAXPAYER_SIZES = ["large", "standard", "small"] as const;
export type KsefTaxpayerSize = (typeof KSEF_TAXPAYER_SIZES)[number];

export const KSEF_MANDATORY_FROM: Readonly<Record<KsefTaxpayerSize, string>> = {
  large: "2026-02-01",
  standard: "2026-04-01",
  small: "2027-01-01",
};

export const KSEF_PENALTIES_FROM = "2027-01-01";

export type KsefConnectionConfig = {
  provider: "ksef";
  nip: string;
  taxpayerSize: KsefTaxpayerSize;
};

export const CFDI_AUTH_MODES = ["token", "user_password"] as const;
export type CfdiAuthMode = (typeof CFDI_AUTH_MODES)[number];

export type SwSapienConnectionConfig = {
  provider: "sw_sapien";
  authMode: CfdiAuthMode;
  rfc: string;
  issuerName: string;
  taxRegime: string;
  expeditionPostalCode: string;
  productCode: string;
  unitCode: string;
  series: string | null;
  timeZone: string;
};

export type EInvoiceConnectionConfig =
  | FattureInCloudConnectionConfig
  | MoloniConnectionConfig
  | HoldedConnectionConfig
  | BillitConnectionConfig
  | StorecoveConnectionConfig
  | PennylaneConnectionConfig
  | AfnorPaConnectionConfig
  | LexwareConnectionConfig
  | DatevConnectionConfig
  | QuickBooksConnectionConfig
  | XeroConnectionConfig
  | KsefConnectionConfig
  | SwSapienConnectionConfig;

export const LEXWARE_DEFAULT_CATEGORIES: LexwareCategoryConfig = {
  domestic: "8f8664a0-fd86-11e1-a21f-0800200c9a66",
  reverseCharge: null,
  export: "ef5b1a6e-f690-4004-9a19-91276348894f",
  exempt: null,
};

export const DATEV_DEFAULT_REVENUE_ACCOUNTS: Readonly<
  Record<DatevChart, DatevRevenueAccounts>
> = {
  SKR03: {
    domestic: "8400",
    reducedRate: "8300",
    reverseCharge: "8337",
    export: "8338",
    exempt: "8100",
  },
  SKR04: {
    domestic: "4400",
    reducedRate: "4300",
    reverseCharge: "4337",
    export: "4338",
    exempt: "4100",
  },
};

export const DATEV_DEFAULT_DEBTOR_ACCOUNT: Readonly<
  Record<DatevChart, string>
> = {
  SKR03: "10000",
  SKR04: "10000",
};

export const PENNYLANE_FLOW_BASE_URL =
  "https://app.pennylane.com/api/external/flow/v1";

export const FATTURE_IN_CLOUD_PAYMENT_METHODS = [
  "MP01",
  "MP02",
  "MP05",
  "MP08",
  "MP12",
  "MP19",
  "MP23",
] as const;
export type FattureInCloudPaymentMethod =
  (typeof FATTURE_IN_CLOUD_PAYMENT_METHODS)[number];

export const LEGAL_INVOICE_STATUSES = [
  "draft",
  "issued",
  "pending",
  "delivered",
  "not_delivered",
  "discarded",
  "accepted",
  "refused",
  "deemed_accepted",
  "error",
  "cancelled",
] as const;
export type LegalInvoiceStatus = (typeof LEGAL_INVOICE_STATUSES)[number];

export function isLegalInvoiceStatus(
  value: unknown,
): value is LegalInvoiceStatus {
  return LEGAL_INVOICE_STATUSES.some((status) => status === value);
}

export const LEGAL_INVOICE_STATUS = defineStatusVocabulary(
  LEGAL_INVOICE_STATUSES,
  {
    draft: {
      label: uiText("Rascunho no emissor"),
      tone: "neutral",
      glyph: "waiting",
    },
    issued: {
      label: uiText("Emitida pelo emissor"),
      tone: "ok",
      glyph: "done",
    },
    pending: {
      label: uiText("Em transmissão"),
      tone: "info",
      glyph: "progress",
    },
    delivered: {
      label: uiText("Entregue ao cliente pelo SdI"),
      tone: "ok",
      glyph: "done",
    },
    not_delivered: {
      label: uiText(
        "Não entregue pelo SdI, disponível na área fiscal do cliente",
      ),
      tone: "warning",
      glyph: "review",
    },
    discarded: {
      label: uiText("Descartada pelo SdI"),
      tone: "critical",
      glyph: "refused",
    },
    accepted: {
      label: uiText("Aceita pelo órgão público"),
      tone: "ok",
      glyph: "done",
    },
    refused: {
      label: uiText("Recusada pelo órgão público"),
      tone: "critical",
      glyph: "refused",
    },
    deemed_accepted: {
      label: uiText("Prazo de resposta encerrado sem recusa"),
      tone: "ok",
      glyph: "steady",
    },
    error: {
      label: uiText("Erro no emissor"),
      tone: "critical",
      glyph: "failed",
    },
    cancelled: {
      label: uiText("Anulada no emissor"),
      tone: "critical",
      glyph: "refused",
    },
  },
);
