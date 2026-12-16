import type { NotificationType, QueueJobType } from "@calibra-facil/schemas";
import type { NotificationContent } from "@calibra-facil/contracts/notification-content";
import type {
  PortalExportJobStatus,
  QueueJobReceiptStatus,
  AppQueueJobStatus,
  NotificationStatus,
} from "@calibra-facil/schemas/machines";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  unique,
  uniqueIndex,
  serial,
  jsonb,
  integer,
  primaryKey,
} from "drizzle-orm/pg-core";
import { calendarDate } from "../calendar-date";
import { organization, user } from "./identity";

export type EmailSuppressionScope = "marketing" | "all";

export type EmailSuppressionReason =
  | "unsubscribed"
  | "complaint"
  | "hard_bounce"
  | "manual";

export type EmailSuppressionSource = "resend_webhook" | "admin" | "api";

export const emailSuppression = pgTable(
  "email_suppression",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    scope: text("scope")
      .$type<EmailSuppressionScope>()
      .default("all")
      .notNull(),
    reason: text("reason").$type<EmailSuppressionReason>().notNull(),
    source: text("source").$type<EmailSuppressionSource>().notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("email_suppression_email_scope_uidx").on(
      table.email,
      table.scope,
    ),
    index("email_suppression_email_idx").on(table.email),
  ],
);

export const emailWebhookEvent = pgTable("email_webhook_event", {
  id: serial("id").primaryKey(),
  svixId: text("svix_id").notNull().unique(),
  eventType: text("event_type").notNull(),
  payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  receivedAt: timestamp("received_at").defaultNow().notNull(),
});

export type NotificationPriority = "HIGH" | "MEDIUM" | "LOW";

export type NotificationChannel = "IN_APP" | "EMAIL";

export type NotificationRelatedEntity = {
  entityType:
    | "job"
    | "asset"
    | "standard"
    | "payment"
    | "customer"
    | "request"
    | "visit"
    | "nc"
    | "capa"
    | "competence"
    | "audit_pack"
    | "pt_plan_item"
    | "service_order";
  entityId: number | string;
  jobId?: string;
};

export const notification = pgTable(
  "notification",
  {
    id: serial("id").primaryKey(),
    recipientUserId: text("recipient_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    type: text("type").$type<NotificationType>().notNull(),
    priority: text("priority")
      .$type<NotificationPriority>()
      .default("MEDIUM")
      .notNull(),
    content: jsonb("content").$type<NotificationContent>().notNull(),
    relatedEntity: jsonb("related_entity").$type<NotificationRelatedEntity>(),
    actionUrl: text("action_url"),
    channelsSent: jsonb("channels_sent")
      .$type<NotificationChannel[]>()
      .default([])
      .notNull(),
    status: text("status")
      .$type<NotificationStatus>()
      .default("UNREAD")
      .notNull(),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at"),
  },
  (table) => [
    index("notification_recipient_user_id_idx").on(table.recipientUserId),
    index("notification_organization_id_idx").on(table.organizationId),
    index("notification_status_idx").on(table.status),
    index("notification_type_idx").on(table.type),
    index("notification_created_at_idx").on(table.createdAt),
    index("notification_org_recipient_created_idx").on(
      table.organizationId,
      table.recipientUserId,
      table.createdAt.desc().nullsFirst(),
    ),
  ],
);

export type NotificationPreferenceMap = {
  [K in NotificationType]?: {
    inApp: boolean;
    email: boolean;
  };
};

export type DigestFrequency = "NONE" | "DAILY" | "WEEKLY";

export const notificationPreference = pgTable(
  "notification_preference",
  {
    id: serial("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => user.id, { onDelete: "cascade" }),
    preferences: jsonb("preferences")
      .$type<NotificationPreferenceMap>()
      .notNull(),
    emailEnabled: boolean("email_enabled").default(true).notNull(),
    notifySelfActions: boolean("notify_self_actions").default(false).notNull(),
    digestFrequency: text("digest_frequency")
      .$type<DigestFrequency>()
      .default("NONE")
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("notification_preference_user_id_uidx").on(table.userId),
  ],
);

export type ScheduledNotificationEntityType =
  | "asset"
  | "standard"
  | "job"
  | "competence"
  | "visit"
  | "signing_certificate"
  | "organization_accreditation"
  | "accredited_scope_line"
  | "pt_plan_item";

export const scheduledNotification = pgTable(
  "scheduled_notification",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    type: text("type").$type<NotificationType>().notNull(),
    entityType: text("entity_type")
      .$type<ScheduledNotificationEntityType>()
      .notNull(),
    entityId: integer("entity_id").notNull(),
    scheduledFor: timestamp("scheduled_for").notNull(),
    leadTimeDays: integer("lead_time_days").default(7).notNull(),
    sentAt: timestamp("sent_at"),
    canceled: boolean("canceled").default(false).notNull(),
    canceledReason: text("canceled_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("scheduled_notification_organization_id_idx").on(
      table.organizationId,
    ),
    index("scheduled_notification_scheduled_for_idx").on(table.scheduledFor),
    index("scheduled_notification_entity_idx").on(
      table.entityType,
      table.entityId,
    ),
    uniqueIndex("scheduled_notification_unique_idx").on(
      table.organizationId,
      table.type,
      table.entityType,
      table.entityId,
      table.leadTimeDays,
    ),
  ],
);

export const scheduledEmailRun = pgTable(
  "scheduled_email_run",
  {
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    recipe: text("recipe").notNull(),
    localDay: calendarDate("local_day").notNull(),
    timeZone: text("time_zone").notNull(),
    claimedAt: timestamp("claimed_at").defaultNow().notNull(),
    claimedUntil: timestamp("claimed_until"),
    completedAt: timestamp("completed_at"),
    attempts: integer("attempts").default(1).notNull(),
    lastError: text("last_error"),
  },
  (table) => [
    primaryKey({
      name: "scheduled_email_run_pkey",
      columns: [table.organizationId, table.recipe, table.localDay],
    }),
  ],
);

export const appQueueJob = pgTable(
  "app_queue_job",
  {
    id: serial("id").primaryKey(),
    type: text("type").$type<QueueJobType>().notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    status: text("status")
      .$type<AppQueueJobStatus>()
      .default("PENDING")
      .notNull(),
    attempts: integer("attempts").default(0).notNull(),
    maxAttempts: integer("max_attempts").default(3).notNull(),
    availableAt: timestamp("available_at").defaultNow().notNull(),
    lockedBy: text("locked_by"),
    lockedAt: timestamp("locked_at"),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("app_queue_job_status_available_idx").on(
      table.status,
      table.availableAt,
    ),
    index("app_queue_job_locked_at_idx").on(table.lockedAt),
    index("app_queue_job_type_idx").on(table.type),
  ],
);

export const queueJobReceipt = pgTable(
  "queue_job_receipt",
  {
    id: serial("id").primaryKey(),
    jobType: text("job_type").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    status: text("status")
      .$type<QueueJobReceiptStatus>()
      .default("RUNNING")
      .notNull(),
    attempts: integer("attempts").default(1).notNull(),
    lockedUntil: timestamp("locked_until").notNull(),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("queue_job_receipt_type_key_unique").on(
      table.jobType,
      table.idempotencyKey,
    ),
    index("queue_job_receipt_completed_at_idx").on(table.completedAt),
  ],
);

export type PortalExportJobKind = "AUDIT_PACK";

export type PortalAuditPackParams = {
  dateFrom: string;
  dateTo: string;
  unitId: number | null;
  include: {
    certificates: boolean;
    fleetReport: boolean;
    verificationIndex: boolean;
  };
  customerIds: number[];
};

export const portalExportJob = pgTable(
  "portal_export_job",
  {
    id: serial("id").primaryKey(),
    kind: text("kind")
      .$type<PortalExportJobKind>()
      .default("AUDIT_PACK")
      .notNull(),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerId: integer("customer_id"),
    customerGroupId: integer("customer_group_id"),
    requestedByUserId: text("requested_by_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    params: jsonb("params").$type<PortalAuditPackParams>().notNull(),
    status: text("status")
      .$type<PortalExportJobStatus>()
      .default("PENDING")
      .notNull(),
    certificateCount: integer("certificate_count"),
    includedJobIds: jsonb("included_job_ids").$type<number[]>(),
    r2Key: text("r2_key"),
    fileSizeBytes: integer("file_size_bytes"),
    failureReason: text("failure_reason"),
    expiresAt: timestamp("expires_at"),
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("portal_export_job_lab_org_idx").on(table.labOrganizationId),
    index("portal_export_job_customer_idx").on(
      table.customerId,
      table.createdAt,
    ),
    index("portal_export_job_group_idx").on(
      table.customerGroupId,
      table.createdAt,
    ),
    index("portal_export_job_status_idx").on(table.status),
  ],
);

export const cronRun = pgTable("cron_run", {
  job: text("job").primaryKey(),
  lockedUntil: timestamp("locked_until", { withTimezone: true }),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  lastSuccessAt: timestamp("last_success_at", { withTimezone: true }),
  lastStatus: text("last_status"),
  lastError: text("last_error"),
  consecutiveFailures: integer("consecutive_failures").default(0).notNull(),
});
