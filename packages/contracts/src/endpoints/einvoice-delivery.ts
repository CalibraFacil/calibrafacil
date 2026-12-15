import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { INTEGRATION_STATUSES } from "@calibra-facil/shared";
import {
  DATEV_CHARTS,
  EINVOICE_DELIVERY_CHANNELS,
  EINVOICE_DELIVERY_ENVIRONMENTS,
  EINVOICE_DELIVERY_ERROR_CODES,
  EINVOICE_DELIVERY_PROVIDERS,
  EINVOICE_TRANSMISSION_STATUSES,
} from "@calibra-facil/shared/einvoice-delivery";
import { nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const providerSchema = z.enum(EINVOICE_DELIVERY_PROVIDERS);
const channelSchema = z.enum(EINVOICE_DELIVERY_CHANNELS);
const environmentSchema = z.enum(EINVOICE_DELIVERY_ENVIRONMENTS);
const transmissionStatusSchema = z.enum(EINVOICE_TRANSMISSION_STATUSES);
const errorCodeSchema = z.enum(EINVOICE_DELIVERY_ERROR_CODES);

const uuidLike = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F-]{8,64}$/);
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .regex(/^https:\/\/[^\s/?#]+(\/[^\s]*)?$/);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const accountNumber = z
  .string()
  .trim()
  .regex(/^[0-9]{1,9}$/);

const billitConfigSchema = z.object({
  provider: z.literal("billit"),
  partyId: z
    .string()
    .trim()
    .regex(/^[0-9]{1,12}$/),
});

const storecoveConfigSchema = z.object({
  provider: z.literal("storecove"),
  legalEntityId: z.number().int().positive(),
});

const pennylaneConfigSchema = z.object({
  provider: z.literal("pennylane"),
});

const afnorConfigSchema = z.object({
  provider: z.literal("afnor_pa"),
  platformName: z.string().trim().min(2).max(120),
  baseUrl: httpsUrl,
  tokenUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .nullable(),
  authMode: z.enum(["token", "client_credentials"]),
});

const lexwareConfigSchema = z.object({
  provider: z.literal("lexware_office"),
  categories: z.object({
    domestic: uuidLike,
    reverseCharge: uuidLike.nullable(),
    export: uuidLike,
    exempt: uuidLike.nullable(),
  }),
  attachEInvoice: z.boolean(),
});

const datevConfigSchema = z.object({
  provider: z.literal("datev"),
  consultantNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{4,7}$/),
  clientNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{1,5}$/),
  fiscalYearStartMonth: z.number().int().min(1).max(12),
  accountLength: z.number().int().min(4).max(8),
  chart: z.enum(DATEV_CHARTS),
  debtorAccount: accountNumber,
  revenueAccounts: z.object({
    domestic: accountNumber,
    reducedRate: accountNumber,
    reverseCharge: accountNumber,
    export: accountNumber,
    exempt: accountNumber,
  }),
  includeEInvoices: z.boolean(),
});

export const einvoiceConnectionConfigSchema = z.discriminatedUnion("provider", [
  billitConfigSchema,
  storecoveConfigSchema,
  pennylaneConfigSchema,
  afnorConfigSchema,
  lexwareConfigSchema,
  datevConfigSchema,
]);
export type EInvoiceConnectionConfigInput = z.infer<
  typeof einvoiceConnectionConfigSchema
>;

const secretSchema = z.string().trim().min(8).max(4000);

export const ConnectEInvoiceDeliverySchema = z.object({
  unitId: z.number().int().positive(),
  environment: environmentSchema,
  config: einvoiceConnectionConfigSchema,
  secret: secretSchema.nullable(),
  clientId: z.string().trim().min(1).max(500).nullable().optional(),
});
export type ConnectEInvoiceDeliveryInput = z.infer<
  typeof ConnectEInvoiceDeliverySchema
>;

export const UpdateEInvoiceDeliverySchema = z.object({
  environment: environmentSchema,
  config: einvoiceConnectionConfigSchema,
});

export const SetEInvoiceDeliveryEnabledSchema = z.object({
  enabled: z.boolean(),
});

export const einvoiceConnectionSchema = z.object({
  id: z.string(),
  unitId: z.number(),
  unitName: z.string(),
  provider: providerSchema,
  channel: channelSchema,
  environment: environmentSchema,
  status: z.enum(INTEGRATION_STATUSES),
  config: einvoiceConnectionConfigSchema,
  secretHint: nullableString,
  accountName: nullableString,
  webhookUrl: nullableString,
  lastValidatedAt: nullableString,
  lastValidationError: nullableString,
  lastPolledAt: nullableString,
  openTransmissions: z.number(),
  failedTransmissions: z.number(),
  createdAt: z.string(),
});
export type EInvoiceConnectionDto = z.infer<typeof einvoiceConnectionSchema>;

export const einvoiceDeliveryOverviewSchema = z.object({
  data: z.array(einvoiceConnectionSchema),
  units: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      country: nullableString,
      providers: z.array(providerSchema),
    }),
  ),
});
export type EInvoiceDeliveryOverviewDto = z.infer<
  typeof einvoiceDeliveryOverviewSchema
>;

export const connectEInvoiceDeliveryResponseSchema = z.object({
  data: einvoiceConnectionSchema,
  webhookToken: nullableString,
});

export const einvoiceTransmissionSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  provider: providerSchema,
  channel: channelSchema,
  environment: environmentSchema,
  status: transmissionStatusSchema,
  format: z.string(),
  processingRule: nullableString,
  recipientScheme: nullableString,
  recipientIdentifier: nullableString,
  fileName: z.string(),
  payloadSha256: z.string(),
  providerReference: nullableString,
  providerStatus: nullableString,
  providerStatusCode: nullableString,
  responseReason: nullableString,
  attempts: z.number(),
  nextAttemptAt: nullableString,
  lastErrorCode: errorCodeSchema.nullable(),
  lastErrorProviderCode: nullableString,
  lastErrorMessage: nullableString,
  submittedAt: nullableString,
  deliveredAt: nullableString,
  respondedAt: nullableString,
  paidAt: nullableString,
  failedAt: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EInvoiceTransmissionDto = z.infer<
  typeof einvoiceTransmissionSchema
>;

export const EINVOICE_CHANNEL_BLOCKS = [
  "not_issued",
  "not_connected",
  "connection_inactive",
  "already_sent",
  "recipient_missing",
  "recipient_not_registered",
  "document_invalid",
  "currency_not_supported",
  "category_missing",
  "export_only",
] as const;
export type EInvoiceChannelBlock = (typeof EINVOICE_CHANNEL_BLOCKS)[number];

export const einvoiceChannelOptionSchema = z.object({
  channel: channelSchema,
  provider: providerSchema.nullable(),
  connectionId: nullableString,
  environment: environmentSchema.nullable(),
  format: nullableString,
  processingRule: nullableString,
  recipientScheme: nullableString,
  recipientIdentifier: nullableString,
  block: z.enum(EINVOICE_CHANNEL_BLOCKS).nullable(),
  problems: z.array(z.string()),
});
export type EInvoiceChannelOptionDto = z.infer<
  typeof einvoiceChannelOptionSchema
>;

export const einvoiceDocumentDeliverySchema = z.object({
  sellerCountry: z.string(),
  channels: z.array(einvoiceChannelOptionSchema),
  transmissions: z.array(einvoiceTransmissionSchema),
  publicBuyer: z.boolean(),
});
export type EInvoiceDocumentDeliveryDto = z.infer<
  typeof einvoiceDocumentDeliverySchema
>;

export const SendEInvoiceSchema = z.object({
  channel: channelSchema,
});

export const DatevExportQuerySchema = z.object({
  from: isoDate,
  to: isoDate,
});

export const lexwareCategorySchema = z.object({
  id: z.string(),
  name: z.string(),
  groupName: nullableString,
});

const dataSchema = <TShape extends z.ZodType>(shape: TShape) =>
  z.object({ data: shape });

const cloudOnly = {
  policy: "cloud-only",
  desktopLabel: "Integrações",
} as const;

const DOCUMENT_LABEL = "Faturas eletrônicas";

export const einvoiceDeliveryEndpoints = {
  listConnections: endpoint({
    method: "get",
    path: "/api/einvoice-delivery/connections",
    response: einvoiceDeliveryOverviewSchema,
    failure: uiText("Erro ao carregar as integrações de fatura eletrônica"),
    ...cloudOnly,
  }),
  connect: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/connections",
    body: ConnectEInvoiceDeliverySchema,
    response: connectEInvoiceDeliveryResponseSchema,
    failure: uiText("Falha ao conectar a integração"),
    ...cloudOnly,
  }),
  updateConnection: endpoint({
    method: "put",
    path: "/api/einvoice-delivery/connections/:id",
    body: UpdateEInvoiceDeliverySchema,
    response: dataSchema(einvoiceConnectionSchema),
    failure: uiText("Falha ao salvar a integração"),
    ...cloudOnly,
  }),
  testConnection: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/connections/:id/test",
    response: dataSchema(einvoiceConnectionSchema),
    failure: uiText("Falha ao testar a integração"),
    ...cloudOnly,
  }),
  setConnectionEnabled: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/connections/:id/enabled",
    body: SetEInvoiceDeliveryEnabledSchema,
    response: dataSchema(einvoiceConnectionSchema),
    failure: uiText("Falha ao ativar ou desativar a integração"),
    ...cloudOnly,
  }),
  disconnect: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/connections/:id/disconnect",
    response: dataSchema(einvoiceConnectionSchema),
    failure: uiText("Falha ao desconectar a integração"),
    ...cloudOnly,
  }),
  listLexwareCategories: endpoint({
    method: "get",
    path: "/api/einvoice-delivery/connections/:id/lexware-categories",
    response: dataSchema(z.array(lexwareCategorySchema)),
    failure: uiText("Erro ao carregar as categorias do Lexware Office"),
    ...cloudOnly,
  }),
  getDatevExport: endpoint({
    method: "get",
    path: "/api/einvoice-delivery/connections/:id/datev",
    query: DatevExportQuerySchema,
    response: z.unknown(),
    failure: uiText("Erro ao gerar a exportação DATEV"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["export"] },
  }),
  getDocumentDelivery: endpoint({
    method: "get",
    path: "/api/finance/documents/:id/einvoice-delivery",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceDocumentDeliverySchema),
    failure: uiText("Erro ao carregar os envios da fatura eletrônica"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["read"] },
  }),
  sendDocument: endpoint({
    method: "post",
    path: "/api/finance/documents/:id/einvoice-delivery",
    params: z.object({ id: routeId }),
    body: SendEInvoiceSchema,
    response: dataSchema(einvoiceDocumentDeliverySchema),
    failure: uiText("Erro ao enviar a fatura eletrônica"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["export"] },
  }),
  getCreditNoteDelivery: endpoint({
    method: "get",
    path: "/api/finance/credit-notes/:id/einvoice-delivery",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceDocumentDeliverySchema),
    failure: uiText("Erro ao carregar os envios da nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["read"] },
  }),
  sendCreditNote: endpoint({
    method: "post",
    path: "/api/finance/credit-notes/:id/einvoice-delivery",
    params: z.object({ id: routeId }),
    body: SendEInvoiceSchema,
    response: dataSchema(einvoiceDocumentDeliverySchema),
    failure: uiText("Erro ao enviar a nota de crédito eletrônica"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["export"] },
  }),
  retryTransmission: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/transmissions/:id/retry",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceTransmissionSchema),
    failure: uiText("Erro ao reenviar"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["export"] },
  }),
  refreshTransmission: endpoint({
    method: "post",
    path: "/api/einvoice-delivery/transmissions/:id/refresh",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceTransmissionSchema),
    failure: uiText("Erro ao consultar o provedor"),
    policy: "cloud-only",
    desktopLabel: DOCUMENT_LABEL,
    permission: { financial: ["read"] },
  }),
} as const satisfies EndpointGroup;
