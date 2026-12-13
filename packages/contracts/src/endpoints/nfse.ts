import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  LinkNfseInputSchema,
  NFSE_CERTIFICATE_REFUSALS,
  NFSE_DOCUMENT_SOURCES,
  NFSE_DOCUMENT_STATUSES,
  NFSE_ENVIRONMENTS,
  NFSE_ISS_RETENTIONS,
  NFSE_PROFILE_BLOCKERS,
  NFSE_SIMPLES_OPTIONS,
  NFSE_SIMPLES_TAX_REGIMES,
  NFSE_SPECIAL_TAX_REGIMES,
  NfseFiscalProfileInputSchema,
  ServiceFiscalCodeInputSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, unitContextSchema } from "../common";
import { endpoint, noContent, routeId, type EndpointGroup } from "./define";

/**
 * The laboratory's own NFS-e (Brazilian service invoice): the fiscal settings
 * of a unit and the fiscal codes of its services. Response schemas are wire
 * schemas written from what `apps/api/src/domains/finance/routes/nfse.ts`
 * returns; the request schemas live in `@calibra-facil/schemas` (`nfse.ts`).
 *
 * Cloud-only: fiscal documents are never issued or configured offline.
 */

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
  subjectCpfCnpj: nullableString,
  validUntil: z.string(),
  /** Whether this wallet certificate may sign and transmit the unit's NFS-e. */
  eligible: z.boolean(),
  refusalCode: z.enum(NFSE_CERTIFICATE_REFUSALS).nullable(),
  refusalMessage: nullableString,
});
export type NfseCertificateOption = z.infer<typeof certificateOptionSchema>;

export const nfseSettingsResponseSchema = z.object({
  unit: unitContextSchema,
  /** Who issues: the unit when it declares a CNPJ, else the organization. */
  emitter: z.object({
    source: z.enum(["unit", "organization"]),
    cnpj: nullableString,
    legalName: nullableString,
    city: nullableString,
    state: nullableString,
  }),
  profile: fiscalProfileSchema.nullable(),
  certificates: z.array(certificateOptionSchema),
  /** What stops the unit from issuing; empty when the settings are complete. */
  blockers: z.array(profileBlockerSchema),
});
export type NfseSettingsResponse = z.infer<typeof nfseSettingsResponseSchema>;

const serviceFiscalCodeSchema = z.object({
  nationalTaxCode: z.string(),
  /** The LC 116 item the national code belongs to (`17.09`). */
  lc116Item: nullableString,
  municipalTaxCode: nullableString,
  nbsCode: nullableString,
  issRateBps: nullableNumber,
  issRetention: z.enum(NFSE_ISS_RETENTIONS),
  updatedAt: z.string(),
});

const serviceFiscalCodeRowSchema = z.object({
  serviceId: z.number(),
  serviceName: z.string(),
  isActive: z.boolean(),
  /** Null: the service has no fiscal codes and cannot be invoiced. */
  code: serviceFiscalCodeSchema.nullable(),
});
export type ServiceFiscalCodeRow = z.infer<typeof serviceFiscalCodeRowSchema>;

export const serviceFiscalCodesResponseSchema = z.object({
  unit: unitContextSchema,
  data: z.array(serviceFiscalCodeRowSchema),
});
export type ServiceFiscalCodesResponse = z.infer<
  typeof serviceFiscalCodesResponseSchema
>;

const serviceIdParams = z.object({ serviceId: routeId });

// ---------------------------------------------------------------------------
// NFS-e records
// ---------------------------------------------------------------------------

const nfseRejectionSchema = z.object({ code: z.string(), message: z.string() });

export const nfseDocumentSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  billingDocumentId: z.number(),
  /** Issued here, or issued elsewhere and linked. */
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
  /** When the record was last confirmed against the national system. */
  verifiedAt: nullableString,
  rejections: z.array(nfseRejectionSchema),
  cancelReason: nullableString,
  canceledAt: nullableString,
  /** The public consultation page of the note (production notes only). */
  consultUrl: nullableString,
  /** The billing lines this note covers (empty for a linked note). */
  lines: z.array(
    z.object({ billingDocumentItemId: z.number(), amountCents: z.number() }),
  ),
  createdAt: z.string(),
});
export type NfseDocument = z.infer<typeof nfseDocumentSchema>;

/**
 * Differences between a linked note and the billing document it was linked
 * to. They do not block the link: the person decides what they mean.
 */
export const NFSE_LINK_WARNINGS = [
  "customer_differs",
  "amount_differs",
  "not_verified",
] as const;
export type NfseLinkWarning = (typeof NFSE_LINK_WARNINGS)[number];

export const nfseDocumentsResponseSchema = z.object({
  data: z.array(nfseDocumentSchema),
});
export type NfseDocumentsResponse = z.infer<typeof nfseDocumentsResponseSchema>;

const nfseDocumentIdParams = z.object({ id: routeId });

/** What the national system said about a note when it was last asked. */
export const NFSE_REMOTE_STATES = [
  "authorized",
  "canceled",
  "substituted",
] as const;

/**
 * The outcome of importing a note from the national system by its access key:
 * the record as it is now, and what the import found.
 */
export const nfseImportResponseSchema = z.object({
  data: nfseDocumentSchema,
  result: z.object({
    /** The environment the note was found in. */
    environment: z.enum(NFSE_ENVIRONMENTS),
    /** The note's state there; null when its events could not be read. */
    remoteState: z.enum(NFSE_REMOTE_STATES).nullable(),
    /** The fields of the record the import filled in or corrected. */
    updatedFields: z.array(z.string()),
  }),
});
export type NfseImportResponse = z.infer<typeof nfseImportResponseSchema>;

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
  /** The NFS-e records of one billing document, newest first. */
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
  /** Links a note issued elsewhere, by its access key or its XML. */
  linkDocument: endpoint({
    method: "post",
    path: "/api/finance/nfse/documents/link",
    body: LinkNfseInputSchema,
    response: z.object({
      data: nfseDocumentSchema,
      warnings: z.array(z.enum(NFSE_LINK_WARNINGS)),
    }),
    status: 201,
    failure: uiText("Erro ao vincular a NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  /** Unlinks a linked note, or discards a draft. Nothing else can be removed. */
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
  /**
   * Read-only import: fetches the note from the national system by its access
   * key, with the laboratory's certificate, and fills in or verifies the
   * record. Nothing is sent that changes a fiscal document.
   */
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
  /** A short-lived link to the note's XML or DANFSe PDF. */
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
