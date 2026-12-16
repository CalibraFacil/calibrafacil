import { z } from "zod";
import type { NotificationType } from "./notification-types";

export const AUDIT_CHAIN_BREAK_KINDS = [
  "sequence_gap",
  "prev_hash_mismatch",
  "row_hash_mismatch",
  "unchained_row",
  "checkpoint_missing",
  "checkpoint_mismatch",
] as const;
export type AuditChainBreakKind = (typeof AUDIT_CHAIN_BREAK_KINDS)[number];

export const SIGNING_LAPSE_KINDS = [
  "master_key_missing",
  "certificate_revoked",
  "certificate_expired",
  "no_default_certificate",
] as const;
export type SigningLapseKind = (typeof SIGNING_LAPSE_KINDS)[number];

export type SigningLapse = {
  kind: SigningLapseKind;
  expiredOn: string | null;
  icpBrasil: boolean;
};

export interface NotificationPayloads {
  CALIBRATION_REQUEST_SUBMITTED: { requestId: number };
  CALIBRATION_REQUEST_UNDER_REVIEW: { requestId: number; actorUserId: string };
  CALIBRATION_REQUEST_APPROVED: { requestId: number; actorUserId: string };
  CALIBRATION_REQUEST_REJECTED: {
    requestId: number;
    actorUserId: string;
    reason: string;
  };
  CALIBRATION_REQUEST_CONVERTED: {
    requestId: number;
    actorUserId: string;
    jobCodes: string[];
  };
  VISIT_SCHEDULED: { visitId: number; actorUserId: string };
  VISIT_CONFIRMED: { visitId: number; actorUserId: string };
  VISIT_RESCHEDULED: { visitId: number; actorUserId: string };
  VISIT_CANCELLED: { visitId: number; actorUserId: string; reason?: string };
  VISIT_REMINDER: { visitId: number };
  VISIT_CUSTOMER_CONFIRMED: { visitId: number; actorUserId: string };
  VISIT_RESCHEDULE_REQUESTED: { visitId: number; actorUserId: string };
  VISIT_RESCHEDULE_DECLINED: {
    visitId: number;
    actorUserId: string;
    reason?: string;
  };
  JOB_SUBMITTED_FOR_REVIEW: { jobId: number; submittedByUserId: string };
  JOB_APPROVED: { jobId: number; approvedByUserId: string };
  JOB_REJECTED: { jobId: number; rejectedByUserId: string; reason: string };
  JOB_ASSIGNED: {
    jobId: number;
    technicianId: string;
    assignedByUserId: string;
  };
  JOB_OVERDUE: { jobId: number };
  SIGNING_CERTIFICATE_LAPSED: { jobId: number; lapse: SigningLapse };
  CERTIFICATE_READY: { jobId: number };
  CERTIFICATE_ISSUED: { jobId: number };
  ASSET_FOUND_OUT_OF_TOLERANCE: { jobId: number };
  AUDIT_PACK_READY: { exportId: number };
  CERTIFICATE_AMENDED: {
    originalJobId: number;
    amendedJobId: number;
    reason: string | null;
  };
  ASSET_DUE_FOR_RECALIBRATION: { assetId: number; organizationId: string };
  ASSET_DUE_FOR_LEGAL_VERIFICATION: { assetId: number; organizationId: string };
  STANDARD_EXPIRING: { standardId: number; organizationId: string };
  PT_PLAN_DUE: { planItemId: number; organizationId: string };
  STANDARD_EXPIRED: { standardId: number; organizationId: string };
  SIGNING_CERTIFICATE_EXPIRING: {
    certificateId: number;
    organizationId: string;
    context: { daysRemaining: number };
  };
  AUDIT_CHAIN_BROKEN: {
    organizationId: string;
    context: {
      table: string;
      kind: AuditChainBreakKind;
      chainSeq: number | null;
      rowId: number | null;
    };
  };
  ACCREDITATION_EXPIRING: {
    organizationId: string;
    context: { daysRemaining: number; validUntil: Date };
  };
  ACCREDITED_SCOPE_LINE_EXPIRING: {
    scopeLineId: number;
    organizationId: string;
    context: { daysRemaining: number };
  };
  NC_CREATED: {
    ncId: number;
    ncNumber: string;
    ncType: "work" | "equipment" | "documentation" | "out_of_tolerance";
    description: string;
    organizationId: string;
    createdByUserId: string;
  };
  OOT_NOTIFICATION_ACKNOWLEDGED: {
    notificationId: number;
    ncId: number;
    ncNumber: string;
    organizationId: string;
  };
  NC_ESCALATED_TO_CAPA: {
    ncId: number;
    ncNumber: string;
    capaId: number;
    capaNumber: string;
    description: string;
    organizationId: string;
    escalatedByUserId: string;
  };
  COMPETENCE_EXPIRING: { competenceId: number; organizationId: string };
  COMPETENCE_EXPIRED: { competenceId: number; organizationId: string };
  COMPETENCE_REQUESTED: {
    competenceId: number;
    organizationId: string;
    requestedByUserId: string;
  };
  COMPETENCE_APPROVED: {
    competenceId: number;
    organizationId: string;
    approvedByUserId: string;
  };
  SERVICE_ORDER_QUOTE_APPROVED: {
    serviceOrderId: number;
    quoteId: number;
    organizationId: string;
  };
  SERVICE_ORDER_QUOTE_REJECTED: {
    serviceOrderId: number;
    quoteId: number;
    organizationId: string;
  };
}

const id = z.number();
const userId = z.string();
const organizationId = z.string();

const quoteDecision = z.object({
  serviceOrderId: id,
  quoteId: id,
  organizationId,
});

export const NOTIFICATION_PAYLOAD_SCHEMAS: {
  [T in NotificationType]: z.ZodType<NotificationPayloads[T]>;
} = {
  CALIBRATION_REQUEST_SUBMITTED: z.object({ requestId: id }),
  CALIBRATION_REQUEST_UNDER_REVIEW: z.object({
    requestId: id,
    actorUserId: userId,
  }),
  CALIBRATION_REQUEST_APPROVED: z.object({
    requestId: id,
    actorUserId: userId,
  }),
  CALIBRATION_REQUEST_REJECTED: z.object({
    requestId: id,
    actorUserId: userId,
    reason: z.string(),
  }),
  CALIBRATION_REQUEST_CONVERTED: z.object({
    requestId: id,
    actorUserId: userId,
    jobCodes: z.array(z.string()),
  }),
  VISIT_SCHEDULED: z.object({ visitId: id, actorUserId: userId }),
  VISIT_CONFIRMED: z.object({ visitId: id, actorUserId: userId }),
  VISIT_RESCHEDULED: z.object({ visitId: id, actorUserId: userId }),
  VISIT_CANCELLED: z.object({
    visitId: id,
    actorUserId: userId,
    reason: z.string().optional(),
  }),
  VISIT_REMINDER: z.object({ visitId: id }),
  VISIT_CUSTOMER_CONFIRMED: z.object({ visitId: id, actorUserId: userId }),
  VISIT_RESCHEDULE_REQUESTED: z.object({ visitId: id, actorUserId: userId }),
  VISIT_RESCHEDULE_DECLINED: z.object({
    visitId: id,
    actorUserId: userId,
    reason: z.string().optional(),
  }),
  JOB_SUBMITTED_FOR_REVIEW: z.object({
    jobId: id,
    submittedByUserId: userId,
  }),
  JOB_APPROVED: z.object({ jobId: id, approvedByUserId: userId }),
  JOB_REJECTED: z.object({
    jobId: id,
    rejectedByUserId: userId,
    reason: z.string(),
  }),
  JOB_ASSIGNED: z.object({
    jobId: id,
    technicianId: userId,
    assignedByUserId: userId,
  }),
  JOB_OVERDUE: z.object({ jobId: id }),
  SIGNING_CERTIFICATE_LAPSED: z.object({
    jobId: id,
    lapse: z.object({
      kind: z.enum(SIGNING_LAPSE_KINDS),
      expiredOn: z.iso.date().nullable(),
      icpBrasil: z.boolean(),
    }),
  }),
  CERTIFICATE_READY: z.object({ jobId: id }),
  CERTIFICATE_ISSUED: z.object({ jobId: id }),
  ASSET_FOUND_OUT_OF_TOLERANCE: z.object({ jobId: id }),
  AUDIT_PACK_READY: z.object({ exportId: id }),
  CERTIFICATE_AMENDED: z.object({
    originalJobId: id,
    amendedJobId: id,
    reason: z.string().nullable(),
  }),
  ASSET_DUE_FOR_RECALIBRATION: z.object({ assetId: id, organizationId }),
  ASSET_DUE_FOR_LEGAL_VERIFICATION: z.object({ assetId: id, organizationId }),
  STANDARD_EXPIRING: z.object({ standardId: id, organizationId }),
  PT_PLAN_DUE: z.object({ planItemId: id, organizationId }),
  STANDARD_EXPIRED: z.object({ standardId: id, organizationId }),
  SIGNING_CERTIFICATE_EXPIRING: z.object({
    certificateId: id,
    organizationId,
    context: z.object({ daysRemaining: z.number() }),
  }),
  AUDIT_CHAIN_BROKEN: z.object({
    organizationId,
    context: z.object({
      table: z.string(),
      kind: z.enum(AUDIT_CHAIN_BREAK_KINDS),
      chainSeq: z.number().nullable(),
      rowId: z.number().nullable(),
    }),
  }),
  ACCREDITATION_EXPIRING: z.object({
    organizationId,
    context: z.object({
      daysRemaining: z.number(),
      validUntil: z.coerce.date(),
    }),
  }),
  ACCREDITED_SCOPE_LINE_EXPIRING: z.object({
    scopeLineId: id,
    organizationId,
    context: z.object({ daysRemaining: z.number() }),
  }),
  NC_CREATED: z.object({
    ncId: id,
    ncNumber: z.string(),
    ncType: z.enum(["work", "equipment", "documentation", "out_of_tolerance"]),
    description: z.string(),
    organizationId,
    createdByUserId: userId,
  }),
  OOT_NOTIFICATION_ACKNOWLEDGED: z.object({
    notificationId: id,
    ncId: id,
    ncNumber: z.string(),
    organizationId,
  }),
  NC_ESCALATED_TO_CAPA: z.object({
    ncId: id,
    ncNumber: z.string(),
    capaId: id,
    capaNumber: z.string(),
    description: z.string(),
    organizationId,
    escalatedByUserId: userId,
  }),
  COMPETENCE_EXPIRING: z.object({ competenceId: id, organizationId }),
  COMPETENCE_EXPIRED: z.object({ competenceId: id, organizationId }),
  COMPETENCE_REQUESTED: z.object({
    competenceId: id,
    organizationId,
    requestedByUserId: userId,
  }),
  COMPETENCE_APPROVED: z.object({
    competenceId: id,
    organizationId,
    approvedByUserId: userId,
  }),
  SERVICE_ORDER_QUOTE_APPROVED: quoteDecision,
  SERVICE_ORDER_QUOTE_REJECTED: quoteDecision,
};

export function parseNotificationPayload<T extends NotificationType>(
  type: T,
  payload: unknown,
): NotificationPayloads[T] {
  const schema: z.ZodType<NotificationPayloads[T]> =
    NOTIFICATION_PAYLOAD_SCHEMAS[type];
  return schema.parse(payload);
}
