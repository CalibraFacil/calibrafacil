import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CancelNfseInputSchema,
  CloseHeldNfseInputSchema,
  ConfirmNfseInputSchema,
  LinkNfseInputSchema,
  NFSE_CERTIFICATE_REFUSALS,
  NFSE_DOCUMENT_SOURCES,
  NFSE_DOCUMENT_STATUSES,
  NFSE_ENVIRONMENTS,
  NFSE_IBSCBS_GAPS,
  NFSE_IBSCBS_SIMPLES_REGIMES,
  NFSE_ISS_RETENTIONS,
  NFSE_PROFILE_BLOCKERS,
  NFSE_SIMPLES_ACTIVITIES,
  NFSE_SIMPLES_OPTIONS,
  NFSE_SIMPLES_TAX_REGIMES,
  NFSE_SPECIAL_TAX_REGIMES,
  NfseDpsDraftSchema,
  NfseFiscalProfileInputSchema,
  PrepareNfseInputSchema,
  ServiceFiscalCodeInputSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, unitContextSchema } from "../common";
import { nfseIssueBlockerSchema } from "../nfse-blockers";
import { endpoint, noContent, routeId, type EndpointGroup } from "./define";

const DESKTOP_LABEL = "NFS-e";

const profileBlockerSchema = z.object({
  code: z.enum(NFSE_PROFILE_BLOCKERS),
  message: z.string(),
});

const fiscalProfileSchema = z.object({
  municipalRegistration: nullableString,
  municipalityCode: z.string(),
  simplesOption: z.enum(NFSE_SIMPLES_OPTIONS),
  simplesTaxRegime: z.enum(NFSE_SIMPLES_TAX_REGIMES).nullable(),
  ibsCbsSimplesRegime: z.enum(NFSE_IBSCBS_SIMPLES_REGIMES).nullable(),
  specialTaxRegime: z.enum(NFSE_SPECIAL_TAX_REGIMES),
  signingCertificateId: nullableNumber,
  environment: z.enum(NFSE_ENVIRONMENTS),
  productionEnabledAt: nullableString,
  dpsSeries: z.number(),
  nextDpsNumber: z.number(),
  approximateTaxBps: nullableNumber,
  fallbackServiceId: nullableNumber,
  updatedAt: z.string(),
});
export type NfseFiscalProfile = z.infer<typeof fiscalProfileSchema>;

const certificateOptionSchema = z.object({
  id: z.number(),
  name: z.string(),
  subjectCn: z.string(),
  validUntil: z.string(),
  eligible: z.boolean(),
  refusalCode: z.enum(NFSE_CERTIFICATE_REFUSALS).nullable(),
  refusalMessage: nullableString,
});
export type NfseCertificateOption = z.infer<typeof certificateOptionSchema>;

const erpIssuingNotesSchema = z
  .object({
    provider: z.enum(["omie", "conta_azul"]),
    erpName: z.string(),
    integrationId: z.string(),
    integrationName: z.string(),
    scope: z.enum(["unit", "all_units"]),
    unitId: nullableNumber,
    unitName: nullableString,
  })
  .nullable();
export type NfseErpIssuingNotes = z.infer<typeof erpIssuingNotesSchema>;

const nfseSettingsResponseSchemaShape = z.object({
  unit: unitContextSchema,
  emitter: z.object({
    source: z.enum(["unit", "organization"]),
    cnpj: nullableString,
    legalName: nullableString,
    city: nullableString,
    subdivision: nullableString,
    municipalityCode: nullableString,
  }),
  profile: fiscalProfileSchema.nullable(),
  certificates: z.array(certificateOptionSchema),
  blockers: z.array(profileBlockerSchema),
  erpIssuingNotes: erpIssuingNotesSchema,
});
export interface NfseSettingsResponse extends z.infer<
  typeof nfseSettingsResponseSchemaShape
> {}
export const nfseSettingsResponseSchema: z.ZodType<NfseSettingsResponse> =
  nfseSettingsResponseSchemaShape;

const serviceFiscalCodeSchema = z.object({
  nationalTaxCode: z.string(),
  lc116Item: nullableString,
  municipalTaxCode: nullableString,
  nbsCode: nullableString,
  issRateBps: nullableNumber,
  issRetention: z.enum(NFSE_ISS_RETENTIONS),
  simplesActivityCode: z.enum(NFSE_SIMPLES_ACTIVITIES).nullable(),
  ibsCbsOperationAtLab: nullableString,
  ibsCbsOperationOnSite: nullableString,
  ibsCbsCst: nullableString,
  ibsCbsClassCode: nullableString,
  updatedAt: z.string(),
});

const serviceFiscalCodeRowSchema = z.object({
  serviceId: z.number(),
  serviceName: z.string(),
  isActive: z.boolean(),
  code: serviceFiscalCodeSchema.nullable(),
});
export type ServiceFiscalCodeRow = z.infer<typeof serviceFiscalCodeRowSchema>;

const serviceFiscalCodesResponseSchemaShape = z.object({
  unit: unitContextSchema,
  data: z.array(serviceFiscalCodeRowSchema),
});
export interface ServiceFiscalCodesResponse extends z.infer<
  typeof serviceFiscalCodesResponseSchemaShape
> {}
export const serviceFiscalCodesResponseSchema: z.ZodType<ServiceFiscalCodesResponse> =
  serviceFiscalCodesResponseSchemaShape;

const serviceIdParams = z.object({ serviceId: routeId });

const nfseRejectionSchema = z.object({ code: z.string(), message: z.string() });

const nfseDocumentSchemaShape = z.object({
  id: z.number(),
  publicId: z.string(),
  billingDocumentId: z.number(),
  source: z.enum(NFSE_DOCUMENT_SOURCES),
  status: z.enum(NFSE_DOCUMENT_STATUSES),
  environment: z.enum(NFSE_ENVIRONMENTS).nullable(),
  accessKey: nullableString,
  nfseNumber: nullableString,
  dpsSeries: nullableNumber,
  dpsNumber: nullableNumber,
  issuedAt: nullableString,
  competenceDate: nullableString,
  nationalTaxCode: nullableString,
  description: nullableString,
  serviceAmountCents: nullableNumber,
  netAmountCents: nullableNumber,
  customerTaxId: nullableString,
  customerName: nullableString,
  hasXml: z.boolean(),
  hasPdf: z.boolean(),
  verifiedAt: nullableString,
  signatureVerified: z.boolean(),
  rejections: z.array(nfseRejectionSchema),
  cancelReason: nullableString,
  canceledAt: nullableString,
  consultUrl: nullableString,
  lines: z.array(
    z.object({ billingDocumentItemId: z.number(), amountCents: z.number() }),
  ),
  draft: NfseDpsDraftSchema.nullable(),
  sendAttempts: z.number(),
  lastError: nullableString,
  heldNoteAccessKey: nullableString,
  createdAt: z.string(),
});
export interface NfseDocument extends z.infer<typeof nfseDocumentSchemaShape> {}
export const nfseDocumentSchema: z.ZodType<NfseDocument> =
  nfseDocumentSchemaShape;

export const NFSE_LINK_WARNINGS = [
  "customer_differs",
  "amount_differs",
  "not_verified",
  "signature_not_verified",
] as const;
export type NfseLinkWarning = (typeof NFSE_LINK_WARNINGS)[number];

const nfseDocumentsResponseSchemaShape = z.object({
  data: z.array(nfseDocumentSchema),
});
export interface NfseDocumentsResponse extends z.infer<
  typeof nfseDocumentsResponseSchemaShape
> {}
export const nfseDocumentsResponseSchema: z.ZodType<NfseDocumentsResponse> =
  nfseDocumentsResponseSchemaShape;

const nfseDocumentIdParams = z.object({ id: routeId });

export const NFSE_REMOTE_STATES = [
  "authorized",
  "canceled",
  "substituted",
] as const;

const nfseImportResponseSchemaShape = z.object({
  data: nfseDocumentSchema,
  result: z.object({
    environment: z.enum(NFSE_ENVIRONMENTS),
    remoteState: z.enum(NFSE_REMOTE_STATES).nullable(),
    updatedFields: z.array(z.string()),
  }),
});
export interface NfseImportResponse extends z.infer<
  typeof nfseImportResponseSchemaShape
> {}
export const nfseImportResponseSchema: z.ZodType<NfseImportResponse> =
  nfseImportResponseSchemaShape;

type NfseDocumentResponse = { data: NfseDocument };
const nfseDocumentResponseSchema: z.ZodType<NfseDocumentResponse> = z.object({
  data: nfseDocumentSchema,
});

export type NfseLinkResponse = {
  data: NfseDocument;
  warnings: NfseLinkWarning[];
};
const nfseLinkResponseSchema: z.ZodType<NfseLinkResponse> = z.object({
  data: nfseDocumentSchema,
  warnings: z.array(z.enum(NFSE_LINK_WARNINGS)),
});

const nfseIssueCheckResponseSchemaShape = z.object({
  canIssue: z.boolean(),
  environment: z.enum(NFSE_ENVIRONMENTS).nullable(),
  noteCount: z.number(),
  blockers: z.array(nfseIssueBlockerSchema),
  ibsCbs: z.object({
    requiredFrom: z.string(),
    gapsAtLab: z.array(z.enum(NFSE_IBSCBS_GAPS)),
    gapsOnSite: z.array(z.enum(NFSE_IBSCBS_GAPS)),
    addsToTotal: z.boolean(),
  }),
  erpIssuingNotes: erpIssuingNotesSchema,
});
export interface NfseIssueCheckResponse extends z.infer<
  typeof nfseIssueCheckResponseSchemaShape
> {}
export const nfseIssueCheckResponseSchema: z.ZodType<NfseIssueCheckResponse> =
  nfseIssueCheckResponseSchemaShape;

export const nfseEndpoints = {
  getSettings: endpoint({
    method: "get",
    path: "/api/finance/nfse/settings",
    response: nfseSettingsResponseSchema,
    failure: uiText("Erro ao carregar as configurações da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  saveSettings: endpoint({
    method: "put",
    path: "/api/finance/nfse/settings",
    body: NfseFiscalProfileInputSchema,
    response: nfseSettingsResponseSchema,
    failure: uiText("Erro ao salvar as configurações da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  listServiceCodes: endpoint({
    method: "get",
    path: "/api/finance/nfse/service-codes",
    response: serviceFiscalCodesResponseSchema,
    failure: uiText("Erro ao carregar os códigos fiscais dos serviços"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  saveServiceCode: endpoint({
    method: "put",
    path: "/api/finance/nfse/service-codes/:serviceId",
    params: serviceIdParams,
    body: ServiceFiscalCodeInputSchema,
    response: z.object({ data: serviceFiscalCodeRowSchema }),
    failure: uiText("Erro ao salvar os códigos fiscais do serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  removeServiceCode: endpoint({
    method: "delete",
    path: "/api/finance/nfse/service-codes/:serviceId",
    params: serviceIdParams,
    response: noContent,
    status: 204,
    failure: uiText("Erro ao remover os códigos fiscais do serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  listDocuments: endpoint({
    method: "get",
    path: "/api/finance/nfse/documents",
    query: z.object({ billingDocumentId: routeId }),
    response: nfseDocumentsResponseSchema,
    failure: uiText("Erro ao carregar as NFS-e do documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  linkDocument: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/link",
    body: LinkNfseInputSchema,
    response: nfseLinkResponseSchema,
    status: 201,
    failure: uiText("Erro ao vincular a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  removeDocument: endpoint({
    method: "delete",
    path: "/api/finance/nfse/documents/:id",
    params: nfseDocumentIdParams,
    response: noContent,
    status: 204,
    failure: uiText("Erro ao remover a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_void"] },
  }),
  importDocument: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/import",
    params: nfseDocumentIdParams,
    response: nfseImportResponseSchema,
    failure: uiText("Erro ao conferir a NFS-e no sistema nacional"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  checkIssue: endpoint({
    method: "get",
    path: "/api/finance/nfse/documents/issue-check",
    query: z.object({ billingDocumentId: routeId }),
    response: nfseIssueCheckResponseSchema,
    failure: uiText("Erro ao verificar a emissão da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  prepareIssue: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/prepare",
    body: PrepareNfseInputSchema,
    response: nfseDocumentsResponseSchema,
    status: 201,
    failure: uiText("Erro ao preparar a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  confirmIssue: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/confirm",
    params: nfseDocumentIdParams,
    body: ConfirmNfseInputSchema,
    response: nfseDocumentResponseSchema,
    failure: uiText("Erro ao enviar a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  resendIssue: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/resend",
    params: nfseDocumentIdParams,
    response: nfseDocumentResponseSchema,
    failure: uiText("Erro ao reenviar a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  cancelDocument: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/cancel",
    params: nfseDocumentIdParams,
    body: CancelNfseInputSchema,
    response: nfseDocumentResponseSchema,
    failure: uiText("Erro ao cancelar a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_void"] },
  }),
  closeHeldDocument: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/close-held",
    params: nfseDocumentIdParams,
    body: CloseHeldNfseInputSchema,
    response: nfseDocumentResponseSchema,
    failure: uiText("Erro ao encerrar o registro da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_void"] },
  }),
  requestDanfse: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/:id/danfse",
    params: nfseDocumentIdParams,
    response: nfseDocumentResponseSchema,
    failure: uiText("Erro ao gerar o DANFSe"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  getDocumentFile: endpoint({
    method: "get",
    path: "/api/finance/nfse/documents/:id/files/:kind",
    params: z.object({ id: routeId, kind: z.enum(["xml", "pdf"]) }),
    response: z.object({ url: z.string(), fileName: z.string() }),
    failure: uiText("Erro ao abrir o arquivo da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
} as const satisfies EndpointGroup;
