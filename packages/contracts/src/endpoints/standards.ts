import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  JobStatusSchema,
  CreateReferenceStandardSchema,
  ImpactedCertificatesQuerySchema,
  ListReferenceStandardsQuerySchema,
  MassCompositionProfileCreateSchema,
  MassCompositionProfileUpdateSchema,
  ReferenceStandardKindSchema,
  ReferenceStandardStatusSchema,
  RenewCertificateSchema,
  SendStandardRecallSchema,
  UncertaintyDistributionSchema,
  UpdateReferenceStandardSchema,
} from "@calibra-facil/schemas";
import {
  OOT_NOTIFICATION_STATUSES,
  STANDARD_RECALL_STATUS,
} from "@calibra-facil/schemas/machines";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { certifiedValueSchema, metrologyDataSchema } from "../jobs";
import { endpoint, type EndpointGroup } from "./define";

const standardStatusSchema = ReferenceStandardStatusSchema;

const standardCertificateDocumentSchema = z.object({
  documentId: z.number(),
  r2Key: z.string(),
  fileName: z.string(),
  fileSize: z.number(),
  sha256: z.string(),
  uploadedAt: z.string(),
  certificateNumber: z.string(),
  calibrationDate: z.string(),
  nextCalibrationDate: z.string(),
});
export type StandardCertificateDocument = z.infer<
  typeof standardCertificateDocumentSchema
>;

const standardCompositionProfileSchema = z.object({
  profileKey: z.string(),
  profileClass: nullableString.optional(),
  nominal: z.string(),
  value: z.number(),
  uncertainty: z.number(),
  unit: z.string(),
  maxError: nullableNumber.optional(),
  drift: nullableNumber.optional(),
  buoyancy: nullableNumber.optional(),
  coverageFactor: nullableNumber.optional(),
  quantityAvailable: nullableNumber.optional(),
});

const standardMetrologyDataSchema = metrologyDataSchema.extend({
  compositionProfiles: z.array(standardCompositionProfileSchema),
});

export const standardRecordSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: z.string(),
  kind: ReferenceStandardKindSchema,
  type: nullableString,
  serialNumber: z.string(),
  manufacturer: nullableString,
  model: nullableString,
  certificateNumber: z.string(),
  calibratedBy: nullableString,
  calibrationProviderAccreditationNumber: nullableString.optional(),
  calibrationProviderMraRecognized: z.boolean().optional(),
  calibrationDate: z.string(),
  nextCalibrationDate: z.string(),
  referenceValue: nullableNumber,
  uncertainty: nullableNumber,
  uncertaintyUnit: nullableString,
  coverageFactor: z.number(),
  distribution: UncertaintyDistributionSchema,
  drift: nullableNumber,
  certifiedValues: z.array(certifiedValueSchema).nullable(),
  metrologyData: standardMetrologyDataSchema.nullable(),
  status: standardStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type StandardRecord = z.infer<typeof standardRecordSchema>;

export const standardSchema = standardRecordSchema.extend({
  certificateDocument: standardCertificateDocumentSchema.nullable().optional(),
  isExpired: z.boolean(),
  daysUntilExpiry: z.number(),
});
export type Standard = z.infer<typeof standardSchema>;

export const standardsListResponseSchema = z.object({
  data: z.array(standardSchema),
  pagination: paginationSchema,
});
export type StandardsListResponse = z.infer<typeof standardsListResponseSchema>;

export const standardCertificateDocumentUploadResponseSchema = z.object({
  message: z.string(),
  document: standardCertificateDocumentSchema,
});
export type StandardCertificateDocumentUploadResponse = z.infer<
  typeof standardCertificateDocumentUploadResponseSchema
>;

export const standardCertificateDocumentDownloadResponseSchema = z.object({
  url: z.string(),
  filename: z.string(),
});
export type StandardCertificateDocumentDownloadResponse = z.infer<
  typeof standardCertificateDocumentDownloadResponseSchema
>;

const massCompositionProfileSchema = z.object({
  id: z.number(),
  profileKey: z.string(),
  profileClass: z.string(),
  nominal: z.string(),
  nominalG: z.number(),
  value: z.number(),
  uncertainty: z.number(),
  unit: z.string(),
  maxError: nullableNumber,
  drift: nullableNumber,
  buoyancy: nullableNumber,
  coverageFactor: nullableNumber,
  quantityAvailable: nullableNumber,
});
export type MassCompositionProfile = z.infer<
  typeof massCompositionProfileSchema
>;

export const massCompositionProfilesResponseSchema = z.object({
  data: z.array(massCompositionProfileSchema),
});
export type MassCompositionProfilesResponse = z.infer<
  typeof massCompositionProfilesResponseSchema
>;

const standardAuditEntrySchema = z.object({
  id: z.number(),
  standardId: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedBy: z.string(),
  performedByName: nullableString,
  performedAt: z.string(),
  ipAddress: nullableString,
  reason: nullableString,
});
export type StandardAuditLogEntry = z.infer<typeof standardAuditEntrySchema>;

const impactedCertificateSchema = z.object({
  jobId: z.number(),
  certificateNumber: z.string(),
  status: z.string(),
  approvedAt: nullableString,
  performedAt: nullableString,
  customer: z.object({
    id: z.number(),
    name: z.string(),
    email: nullableString,
  }),
  supersededByJobId: nullableNumber,
  supersededByCertificateNumber: nullableString,
  alreadyNotified: z.boolean(),
});
export type ImpactedCertificate = z.infer<typeof impactedCertificateSchema>;

const inFlightRecallJobSchema = z.object({
  jobId: z.number(),
  certificateNumber: z.string(),
  status: z.string(),
  performedAt: nullableString,
  customer: z.object({ id: z.number(), name: z.string() }),
});
export type InFlightRecallJob = z.infer<typeof inFlightRecallJobSchema>;

const impactedCertificatesResponseSchema = z.object({
  data: z.array(impactedCertificateSchema),
  inFlight: z.array(inFlightRecallJobSchema),
  window: z.object({ from: z.string(), to: z.string() }),
});
export type ImpactedCertificatesData = z.infer<
  typeof impactedCertificatesResponseSchema
>;

const standardRecallNotificationSchema = z.object({
  id: z.number(),
  jobId: z.number(),
  certificateNumber: nullableString,
  recipientName: nullableString,
  recipientEmail: nullableString,
  status: z.enum(OOT_NOTIFICATION_STATUSES),
  sentAt: nullableString,
  acknowledgedAt: nullableString,
  acknowledgedVia: z.enum(["email_link", "portal_link", "manual"]).nullable(),
  bounced: z.boolean(),
});
export type StandardRecallNotification = z.infer<
  typeof standardRecallNotificationSchema
>;

const standardRecallSchema = z.object({
  id: z.number(),
  standardId: z.number(),
  ncId: z.number(),
  ncPublicId: z.string(),
  ncNumber: z.string(),
  status: z.enum(STANDARD_RECALL_STATUS.states),
  fromDate: nullableString,
  toDate: nullableString,
  approvedBy: nullableString,
  approvedAt: nullableString,
  createdAt: z.string(),
  notifications: z.array(standardRecallNotificationSchema),
  counts: z.object({
    total: z.number(),
    sent: z.number(),
    acknowledged: z.number(),
    bounced: z.number(),
    missingEmail: z.number(),
  }),
});
export type StandardRecall = z.infer<typeof standardRecallSchema>;

const standardRecallResponseSchema = z.object({
  data: standardRecallSchema.nullable(),
});
export type StandardRecallData = z.infer<typeof standardRecallResponseSchema>;

const sendStandardRecallResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    recallId: z.number(),
    created: z.number(),
    skipped: z.number(),
  }),
});
export type SendStandardRecallResult = z.infer<
  typeof sendStandardRecallResponseSchema
>;

const standardUsageResponseSchema = z.object({
  data: z.object({
    inUse: z.array(
      z.object({
        id: z.number(),
        publicId: z.string(),
        jobId: z.string(),
        status: JobStatusSchema,
        assetName: nullableString,
        technicianName: nullableString,
      }),
    ),
    inUseTotal: z.number(),
    issuedCount: z.number(),
  }),
});
export type StandardUsageData = z.infer<typeof standardUsageResponseSchema>;

const DESKTOP_LABEL = "Padrões";
const RECALL_LABEL = "Recall de padrão";
const CERTIFICATE_LABEL = "Certificado de padrão";

export const standardEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/standards",
    query: ListReferenceStandardsQuerySchema,
    response: standardsListResponseSchema,
    failure: uiText("Falha ao carregar padrões"),
    policy: "local-first-read-through-sync",
    permission: { standard: ["read"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/standards/:id",
    response: standardSchema,
    failure: uiText("Falha ao carregar padrão"),
    policy: "local-first-read-through-sync",
    permission: { standard: ["read"] },
  }),
  listCompositionProfiles: endpoint({
    method: "get",
    path: "/api/standards/composition-profiles",
    response: massCompositionProfilesResponseSchema,
    failure: uiText("Falha ao carregar perfis de composição"),
    policy: "local-first-read-through-sync",
    permission: { standard: ["read"] },
  }),
  createCompositionProfile: endpoint({
    method: "post",
    path: "/api/standards/composition-profiles",
    body: MassCompositionProfileCreateSchema,
    response: massCompositionProfileSchema,
    status: 201,
    failure: uiText("Erro ao criar perfil de composição"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["create"] },
  }),
  updateCompositionProfile: endpoint({
    method: "put",
    path: "/api/standards/composition-profiles/:id",
    body: MassCompositionProfileUpdateSchema,
    response: massCompositionProfileSchema,
    failure: uiText("Erro ao atualizar perfil de composição"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["update"] },
  }),
  deleteCompositionProfile: endpoint({
    method: "delete",
    path: "/api/standards/composition-profiles/:id",
    response: z.object({ success: z.literal(true), id: z.number() }),
    failure: uiText("Erro ao remover perfil de composição"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["delete"] },
  }),
  auditLog: endpoint({
    method: "get",
    path: "/api/standards/:id/audit-log",
    response: z.object({ data: z.array(standardAuditEntrySchema) }),
    failure: uiText("Falha ao carregar histórico"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/standards",
    body: CreateReferenceStandardSchema,
    response: standardRecordSchema,
    status: 201,
    failure: uiText("Erro ao criar padrão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["create"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/standards/:id",
    body: UpdateReferenceStandardSchema,
    response: standardRecordSchema,
    failure: uiText("Erro ao atualizar padrão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/standards/:id",
    response: z.object({ message: z.string(), data: standardRecordSchema }),
    failure: uiText("Erro ao remover padrão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["delete"] },
  }),
  renew: endpoint({
    method: "post",
    path: "/api/standards/:id/renew",
    body: RenewCertificateSchema,
    response: z.object({ message: z.string(), data: standardRecordSchema }),
    failure: uiText("Erro ao renovar certificado"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["renew"] },
  }),
  getImpactedCertificates: endpoint({
    method: "get",
    path: "/api/standards/:id/impacted-certificates",
    query: ImpactedCertificatesQuerySchema,
    response: impactedCertificatesResponseSchema,
    failure: uiText("Falha ao carregar certificados afetados"),
    policy: "cloud-only",
    desktopLabel: RECALL_LABEL,
    permission: { standard: ["read"] },
  }),
  getUsage: endpoint({
    method: "get",
    path: "/api/standards/:id/usage",
    response: standardUsageResponseSchema,
    failure: uiText("Falha ao carregar as calibrações que usam o padrão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { standard: ["read"] },
  }),
  getRecall: endpoint({
    method: "get",
    path: "/api/standards/:id/recall",
    response: standardRecallResponseSchema,
    failure: uiText("Falha ao carregar recall"),
    policy: "cloud-only",
    desktopLabel: RECALL_LABEL,
    permission: { standard: ["read"] },
  }),
  sendRecall: endpoint({
    method: "post",
    path: "/api/standards/:id/recall/send",
    body: SendStandardRecallSchema,
    response: sendStandardRecallResponseSchema,
    failure: uiText("Erro ao enviar recall"),
    policy: "cloud-only",
    desktopLabel: RECALL_LABEL,
    permission: { standard: ["update"] },
  }),
  uploadCertificateDocument: endpoint({
    method: "post",
    path: "/api/standards/:id/certificate-document",
    response: standardCertificateDocumentUploadResponseSchema,
    failure: uiText("Erro ao enviar certificado do padrão"),
    policy: "cloud-only",
    desktopLabel: CERTIFICATE_LABEL,
    permission: { standard: ["update"] },
  }),
  getCertificateDocumentDownloadUrl: endpoint({
    method: "get",
    path: "/api/standards/:id/certificate-document/download",
    response: standardCertificateDocumentDownloadResponseSchema,
    failure: uiText("Falha ao gerar link do certificado do padrão"),
    policy: "cloud-only",
    desktopLabel: CERTIFICATE_LABEL,
    permission: { standard: ["read"] },
  }),
} as const satisfies EndpointGroup;
