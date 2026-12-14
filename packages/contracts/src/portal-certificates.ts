import { CERTIFICATE_LIFECYCLE_STATUS } from "@calibra-facil/schemas/certificate-lifecycle";
import { CertificateLanguageSchema } from "@calibra-facil/schemas/certificate-language";
import { z } from "zod";

import {
  nullableNumber,
  nullableString,
  paginationSchema,
  scopeVerdictSchema,
} from "./common";

const jsonRecordSchema = z.record(z.string(), z.unknown());
const releaseStatusSchema = z.enum(["RELEASED", "PAYMENT_PENDING"]);
const certificateLifecycleStatusSchema = z.enum(
  CERTIFICATE_LIFECYCLE_STATUS.states,
);

export const portalCertificateListItemSchema = z.object({
  id: z.number(),
  jobId: z.string(),
  certificateName: nullableString,
  status: z.string(),
  performedAt: nullableString,
  approvedAt: nullableString,
  certificateUrl: nullableString,
  verificationToken: z.string(),
  amendmentNumber: nullableNumber,
  assetId: z.number(),
  assetPublicId: z.string(),
  assetName: z.string(),
  assetTag: z.string(),
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetSerialNumber: z.string(),
  serviceName: z.string(),
  labName: z.string(),
  releaseStatus: releaseStatusSchema,
  isSuperseded: z.boolean(),
  isAmendment: z.boolean(),
  certificateStatus: certificateLifecycleStatusSchema,
  withdrawnAt: nullableString,
});
export type PortalCertificateListItem = z.infer<
  typeof portalCertificateListItemSchema
>;

export const portalCertificatesResponseSchema = z.object({
  data: z.array(portalCertificateListItemSchema),
  pagination: paginationSchema,
});
export type PortalCertificatesResponse = z.infer<
  typeof portalCertificatesResponseSchema
>;

const portalCertificateAmendmentSchema = z.object({
  isAmendment: z.boolean(),
  isSuperseded: z.boolean(),
  amendmentNumber: nullableNumber,
  amendmentReason: nullableString,
  supersededAt: nullableString,
  supersedes: z.object({ id: z.number(), jobId: z.string() }).nullable(),
  supersededBy: z
    .object({
      id: z.number(),
      jobId: z.string(),
      amendmentNumber: nullableNumber,
      approvedAt: nullableString,
    })
    .nullable(),
  chain: z.array(
    z.object({
      id: z.number(),
      jobId: z.string(),
      amendmentNumber: nullableNumber,
      approvedAt: nullableString,
      isCurrent: z.boolean(),
    }),
  ),
});

const portalReferenceStandardSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: nullableString.optional(),
  certificateNumber: z.string(),
  calibratedBy: nullableString.optional(),
  calibrationDate: z.string(),
  nextCalibrationDate: nullableString,
  certificateDocument: z
    .object({
      documentId: z.number(),
      fileName: z.string(),
      fileSize: z.number(),
      uploadedAt: z.string(),
      certificateNumber: z.string(),
      calibrationDate: z.string(),
      nextCalibrationDate: z.string(),
    })
    .nullable()
    .optional(),
});

const portalCertificateMethodSnapshotSchema = z
  .object({
    methodName: z.string().optional(),
    methodVersion: z.number().optional(),
    formulas: z
      .array(
        z.object({
          outputKey: z.string(),
          label: nullableString.optional(),
          unit: nullableString.optional(),
        }),
      )
      .nullable()
      .optional(),
  })
  .nullable();

export const portalCertificateDetailSchema = z.object({
  id: z.number(),
  jobId: z.string(),
  status: z.string(),
  performedAt: nullableString,
  approvedAt: nullableString,
  dueDate: nullableString,
  certificateUrl: nullableString,
  releaseStatus: releaseStatusSchema,
  certificateStatus: certificateLifecycleStatusSchema,
  withdrawnAt: nullableString,
  verificationToken: z.string(),
  verdict: z
    .object({
      conformity: z.enum(["CONFORMING", "NON_CONFORMING", "UNKNOWN"]),
      pointsTotal: z.number(),
      pointsWithin: z.number(),
      expandedUncertainty: nullableString,
    })
    .nullable(),
  methodSnapshot: portalCertificateMethodSnapshotSchema,
  results: jsonRecordSchema.nullable(),
  assetId: z.number(),
  assetPublicId: z.string(),
  assetName: z.string(),
  assetTag: z.string(),
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetSerialNumber: z.string(),
  serviceName: z.string(),
  labName: z.string(),
  labLogo: nullableString,
  labEmail: nullableString,
  labPhone: nullableString,
  accreditation: z.object({
    accredited: z.boolean(),
    number: nullableString,
    bodyCode: z.string().optional(),
    bodyName: nullableString.optional(),
    verdict: scopeVerdictSchema.optional(),
  }),
  certificateLanguage: CertificateLanguageSchema.optional(),
  amendment: portalCertificateAmendmentSchema.nullable(),
  onSite: z.object({
    executedOnSite: z.boolean(),
    addressText: nullableString,
  }),
  referenceStandards: z.array(portalReferenceStandardSchema),
});
export type PortalCertificateDetail = z.infer<
  typeof portalCertificateDetailSchema
>;

export const portalDownloadLinkResponseSchema = z.object({
  url: z.string(),
  filename: z.string(),
});
export type PortalDownloadLinkResponse = z.infer<
  typeof portalDownloadLinkResponseSchema
>;

const auditPackStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

export const portalAuditPackSchema = z.object({
  id: z.number(),
  status: auditPackStatusSchema,
  dateFrom: z.string(),
  dateTo: z.string(),
  unitId: nullableNumber,
  unitName: nullableString,
  include: z.object({
    certificates: z.boolean(),
    fleetReport: z.boolean(),
    verificationIndex: z.boolean(),
  }),
  certificateCount: nullableNumber,
  fileSizeBytes: nullableNumber,
  expiresAt: nullableString,
  expired: z.boolean(),
  completedAt: nullableString,
  createdAt: z.string(),
});
export type PortalAuditPack = z.infer<typeof portalAuditPackSchema>;

export const portalAuditPacksResponseSchema = z.object({
  data: z.array(portalAuditPackSchema),
});
export type PortalAuditPacksResponse = z.infer<
  typeof portalAuditPacksResponseSchema
>;

export const portalAuditPackRequestedResponseSchema = z.object({
  id: z.number(),
  status: z.literal("PENDING"),
});
export type PortalAuditPackRequestedResponse = z.infer<
  typeof portalAuditPackRequestedResponseSchema
>;
