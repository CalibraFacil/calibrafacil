import { z } from "zod";
import {
  NOTIFICATION_TYPES,
  type NotificationType,
} from "./notification-types";
import type { NotificationPayloads } from "./notification-payloads";
import {
  INTEGRATION_SYNC_TARGETS,
  INTEGRATION_SYNC_TRIGGERS,
  PUBLIC_API_WEBHOOK_MAX_ATTEMPTS,
} from "@calibra-facil/shared";

const IntegrationSyncTargetSchema = z.enum(INTEGRATION_SYNC_TARGETS);

const IntegrationSyncTriggerSchema = z.enum(INTEGRATION_SYNC_TRIGGERS);

const id = z.number();
const userId = z.string();

const CertificateJobMessageSchema = z.object({
  type: z.literal("CERTIFICATE").optional(),
  jobId: id,
  userId,
});

const LabelJobMessageSchema = z.object({
  type: z.literal("LABEL"),
  jobId: id,
  userId,
});

const ServiceOrderIntakeDocumentJobMessageSchema = z.object({
  type: z.literal("SERVICE_ORDER_INTAKE_DOCUMENT"),
  serviceOrderId: id,
  documentId: id.optional(),
  userId,
});

const ServiceOrderTagJobMessageSchema = z.object({
  type: z.literal("SERVICE_ORDER_TAG"),
  serviceOrderId: id,
  tagId: id.optional(),
  userId,
});

const ServiceOrderQuoteJobMessageSchema = z.object({
  type: z.literal("SERVICE_ORDER_QUOTE"),
  serviceOrderId: id,
  quoteId: id.optional(),
  variant: z.enum(["sent", "approved"]).optional(),
  userId,
});

const ServiceOrderDeliveryReceiptJobMessageSchema = z.object({
  type: z.literal("SERVICE_ORDER_DELIVERY_RECEIPT"),
  serviceOrderId: id,
  documentId: id.optional(),
  userId,
});

const OotNotificationJobMessageSchema = z.object({
  type: z.literal("OOT_NOTIFICATION"),
  notificationId: id,
  userId,
});

const NotificationJobMessageSchema = z.object({
  type: z.literal("NOTIFICATION"),
  notificationType: z.enum(NOTIFICATION_TYPES),
  payload: z.record(z.string(), z.unknown()),
});

const AssetOotNotificationJobMessageSchema = z.object({
  type: z.literal("ASSET_OOT_NOTIFICATION"),
  eventId: id,
  organizationId: z.string(),
  userId,
});

const IntegrationSyncJobMessageSchema = z.object({
  type: z.literal("INTEGRATION_SYNC"),
  provider: z.literal("generic_http").optional(),
  integrationId: z.string(),
  organizationId: z.string(),
  runId: z.string(),
  target: IntegrationSyncTargetSchema,
  limit: z.number(),
  trigger: IntegrationSyncTriggerSchema,
});

export const ContaAzulSyncMessageSchema = z.object({
  type: z.literal("CONTA_AZUL_SYNC"),
  integrationId: z.string(),
  organizationId: z.string(),
  runId: z.string(),
  target: IntegrationSyncTargetSchema,
  limit: z.number(),
  trigger: IntegrationSyncTriggerSchema,
});

export type ContaAzulSyncMessage = z.infer<typeof ContaAzulSyncMessageSchema>;

const WebhookDeliveryJobMessageSchema = z.object({
  type: z.literal("WEBHOOK_DELIVERY"),
  deliveryId: z.string(),
  organizationId: z.string(),
});

const NfseIssueJobMessageSchema = z.object({
  type: z.literal("NFSE_ISSUE"),
  nfseDocumentId: id,
  organizationId: z.string(),
  userId,
});

const NfseDanfseJobMessageSchema = z.object({
  type: z.literal("NFSE_DANFSE"),
  nfseDocumentId: id,
  organizationId: z.string(),
  userId,
});

const AuditPackJobMessageSchema = z.object({
  type: z.literal("AUDIT_PACK"),
  exportId: id,
  userId,
});

const SpcRecomputeJobMessageSchema = z.object({
  type: z.literal("SPC_RECOMPUTE"),
});

const EmailDomainHealthJobMessageSchema = z.object({
  type: z.literal("EMAIL_DOMAIN_HEALTH"),
});

const InstrumentCatalogSyncJobMessageSchema = z.object({
  type: z.literal("INSTRUMENT_CATALOG_SYNC"),
});

const MethodMonteCarloValidationJobMessageSchema = z.object({
  type: z.literal("METHOD_MONTE_CARLO_VALIDATION"),
  runId: id,
  organizationId: z.string(),
});

const RetentionSweepJobMessageSchema = z.object({
  type: z.literal("RETENTION_SWEEP"),
});

export const QueueMessageSchema = z.discriminatedUnion("type", [
  CertificateJobMessageSchema,
  LabelJobMessageSchema,
  ServiceOrderIntakeDocumentJobMessageSchema,
  ServiceOrderTagJobMessageSchema,
  ServiceOrderQuoteJobMessageSchema,
  ServiceOrderDeliveryReceiptJobMessageSchema,
  OotNotificationJobMessageSchema,
  NotificationJobMessageSchema,
  AssetOotNotificationJobMessageSchema,
  IntegrationSyncJobMessageSchema,
  AuditPackJobMessageSchema,
  WebhookDeliveryJobMessageSchema,
  NfseIssueJobMessageSchema,
  NfseDanfseJobMessageSchema,
  SpcRecomputeJobMessageSchema,
  EmailDomainHealthJobMessageSchema,
  InstrumentCatalogSyncJobMessageSchema,
  RetentionSweepJobMessageSchema,
  MethodMonteCarloValidationJobMessageSchema,
]);

export const BackgroundJobMessageSchema = z.discriminatedUnion("type", [
  ...QueueMessageSchema.options,
]);

export type DocumentBackgroundJobMessage =
  | z.infer<typeof CertificateJobMessageSchema>
  | z.infer<typeof LabelJobMessageSchema>
  | z.infer<typeof ServiceOrderIntakeDocumentJobMessageSchema>
  | z.infer<typeof ServiceOrderTagJobMessageSchema>
  | z.infer<typeof ServiceOrderQuoteJobMessageSchema>
  | z.infer<typeof ServiceOrderDeliveryReceiptJobMessageSchema>
  | z.infer<typeof OotNotificationJobMessageSchema>;
export type NotificationBackgroundJobMessage = z.infer<
  typeof NotificationJobMessageSchema
>;
export type AssetOotNotificationBackgroundJobMessage = z.infer<
  typeof AssetOotNotificationJobMessageSchema
>;
export type IntegrationSyncBackgroundJobMessage = z.infer<
  typeof IntegrationSyncJobMessageSchema
>;
export type AuditPackBackgroundJobMessage = z.infer<
  typeof AuditPackJobMessageSchema
>;
export type WebhookDeliveryBackgroundJobMessage = z.infer<
  typeof WebhookDeliveryJobMessageSchema
>;
export type NfseIssueBackgroundJobMessage = z.infer<
  typeof NfseIssueJobMessageSchema
>;
export type NfseDanfseBackgroundJobMessage = z.infer<
  typeof NfseDanfseJobMessageSchema
>;
export type MethodMonteCarloValidationBackgroundJobMessage = z.infer<
  typeof MethodMonteCarloValidationJobMessageSchema
>;
export type QueueMessage = z.infer<typeof QueueMessageSchema>;
export type BackgroundJobMessage = z.infer<typeof BackgroundJobMessageSchema>;

export type BackgroundJobType = NonNullable<BackgroundJobMessage["type"]>;
export type QueueJobType = NonNullable<QueueMessage["type"]>;

export const LONG_QUEUE_JOB_TYPES = [
  "METHOD_MONTE_CARLO_VALIDATION",
] as const satisfies readonly QueueJobType[];

type RetryPolicy = {
  maxAttempts: number;
  firstDelayMs: number;
  factor: number;
  maxDelayMs: number;
};

const INTERNAL_RETRY: RetryPolicy = {
  maxAttempts: 3,
  firstDelayMs: 5_000,
  factor: 2,
  maxDelayMs: 5 * 60_000,
};

const OUTSIDE_SYSTEM_RETRY: RetryPolicy = {
  maxAttempts: PUBLIC_API_WEBHOOK_MAX_ATTEMPTS,
  firstDelayMs: 30_000,
  factor: 4,
  maxDelayMs: 60 * 60_000,
};

const BACKGROUND_JOB_TYPES = {
  CERTIFICATE: { queue: true, retry: INTERNAL_RETRY },
  LABEL: { queue: true, retry: INTERNAL_RETRY },
  SERVICE_ORDER_INTAKE_DOCUMENT: { queue: true, retry: INTERNAL_RETRY },
  SERVICE_ORDER_TAG: { queue: true, retry: INTERNAL_RETRY },
  SERVICE_ORDER_QUOTE: { queue: true, retry: INTERNAL_RETRY },
  SERVICE_ORDER_DELIVERY_RECEIPT: { queue: true, retry: INTERNAL_RETRY },
  OOT_NOTIFICATION: { queue: true, retry: INTERNAL_RETRY },
  NOTIFICATION: { queue: true, retry: INTERNAL_RETRY },
  ASSET_OOT_NOTIFICATION: { queue: true, retry: INTERNAL_RETRY },
  INTEGRATION_SYNC: { queue: true, retry: INTERNAL_RETRY },
  AUDIT_PACK: { queue: true, retry: INTERNAL_RETRY },
  WEBHOOK_DELIVERY: { queue: true, retry: OUTSIDE_SYSTEM_RETRY },
  NFSE_ISSUE: { queue: true, retry: OUTSIDE_SYSTEM_RETRY },
  NFSE_DANFSE: { queue: true, retry: INTERNAL_RETRY },
  SPC_RECOMPUTE: { queue: true, retry: INTERNAL_RETRY },
  EMAIL_DOMAIN_HEALTH: { queue: true, retry: INTERNAL_RETRY },
  INSTRUMENT_CATALOG_SYNC: { queue: true, retry: INTERNAL_RETRY },
  RETENTION_SWEEP: { queue: true, retry: INTERNAL_RETRY },
  METHOD_MONTE_CARLO_VALIDATION: { queue: true, retry: INTERNAL_RETRY },
} as const satisfies Record<
  BackgroundJobType,
  { queue: true; retry: RetryPolicy } | { queue: false }
>;

export function notificationJob<T extends NotificationType>(
  notificationType: T,
  payload: NotificationPayloads[T],
): NotificationBackgroundJobMessage {
  return { type: "NOTIFICATION", notificationType, payload: { ...payload } };
}

export function backgroundJobType<T extends BackgroundJobType>(message: {
  type?: T;
}): T | "CERTIFICATE" {
  return message.type ?? "CERTIFICATE";
}

export function isQueueJobType(value: unknown): value is QueueJobType {
  return (
    typeof value === "string" &&
    Object.entries(BACKGROUND_JOB_TYPES).some(
      ([type, entry]) => type === value && entry.queue,
    )
  );
}

function retryPolicy(type: string | undefined): RetryPolicy {
  return isQueueJobType(type)
    ? BACKGROUND_JOB_TYPES[type].retry
    : INTERNAL_RETRY;
}

export function queueJobMaxAttempts(type: QueueJobType): number {
  return retryPolicy(type).maxAttempts;
}

export function queueJobRetryDelayMs(
  type: string | undefined,
  attempts: number,
): number {
  const { firstDelayMs, factor, maxDelayMs } = retryPolicy(type);
  return Math.min(
    maxDelayMs,
    firstDelayMs * factor ** Math.max(0, attempts - 1),
  );
}

export type BackgroundJobParseResult<TMessage> =
  | { ok: true; message: TMessage }
  | { ok: false; reason: string };

const MAX_REASON_LENGTH = 500;

function describeValue(value: unknown): string {
  return typeof value === "string" ? JSON.stringify(value) : String(value);
}

function readType(value: unknown): unknown {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return undefined;
  }
  return Object.fromEntries(Object.entries(value)).type;
}

function failureReason(value: unknown, error: z.ZodError): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return `Job payload must be a JSON object, received ${
      Array.isArray(value) ? "an array" : value === null ? "null" : typeof value
    }`;
  }

  const type = readType(value);
  const typeIssue = error.issues.find(
    (issue) => issue.code === "invalid_union" && issue.path[0] === "type",
  );
  if (typeIssue) {
    return `Unknown job type ${type === undefined ? "(missing)" : describeValue(type)}`;
  }

  const details = error.issues
    .map((issue) => `${issue.path.join(".") || "(payload)"}: ${issue.message}`)
    .join("; ");
  const reason = `Invalid payload for job type ${
    type === undefined ? "CERTIFICATE" : describeValue(type)
  }: ${details}`;
  return reason.length > MAX_REASON_LENGTH
    ? `${reason.slice(0, MAX_REASON_LENGTH - 1)}…`
    : reason;
}

export function parseBackgroundJobMessage(
  value: unknown,
): BackgroundJobParseResult<BackgroundJobMessage> {
  const result = BackgroundJobMessageSchema.safeParse(value);
  return result.success
    ? { ok: true, message: result.data }
    : { ok: false, reason: failureReason(value, result.error) };
}

export function parseQueueMessage(
  value: unknown,
): BackgroundJobParseResult<QueueMessage> {
  const result = QueueMessageSchema.safeParse(value);
  return result.success
    ? { ok: true, message: result.data }
    : { ok: false, reason: failureReason(value, result.error) };
}
