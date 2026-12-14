import { sql } from "drizzle-orm";
import { calendarDate } from "../calendar-date";
import type {
  AssetOotEventStatus,
  OotNotificationStatus,
  StandardRecallStatus,
} from "@calibra-facil/schemas/machines";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  foreignKey,
  index,
  unique,
  uniqueIndex,
  serial,
  jsonb,
  integer,
  real,
} from "drizzle-orm/pg-core";
import { organization, user } from "./identity";
import { customer } from "./customers";
import { asset } from "./assets";
import { referenceStandard } from "./standards";
import { calibrationJob } from "./jobs";
import { nonConformance } from "./quality";

export const standardRecall = pgTable(
  "standard_recall",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    standardId: integer("standard_id")
      .notNull()
      .references(() => referenceStandard.id, { onDelete: "restrict" }),
    ncId: integer("nc_id")
      .notNull()
      .references(() => nonConformance.id, { onDelete: "restrict" }),
    status: text("status")
      .$type<StandardRecallStatus>()
      .default("DRAFT")
      .notNull(),
    fromDate: timestamp("from_date"),
    toDate: timestamp("to_date"),
    approvedBy: text("approved_by").references(() => user.id, {
      onDelete: "restrict",
    }),
    approvedAt: timestamp("approved_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("standard_recall_organization_id_idx").on(table.organizationId),
    index("standard_recall_standard_id_idx").on(table.standardId),
    uniqueIndex("standard_recall_nc_uidx").on(table.ncId),
  ],
);

export type OotImpactAssessmentConclusion =
  | "no_significant_impact"
  | "impact_confirmed"
  | "inconclusive";

export type OotImpactAssessmentItemDisposition =
  | "no_impact"
  | "recheck"
  | "notify_downstream"
  | "other";

export type OotImpactAssessmentItem = {
  description: string;
  disposition: OotImpactAssessmentItemDisposition;
  note?: string | null;
};

export const ootImpactAssessment = pgTable(
  "oot_impact_assessment",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    ncId: integer("nc_id")
      .notNull()
      .references(() => nonConformance.id, { onDelete: "restrict" }),
    deviationSummary: text("deviation_summary").notNull(),
    deviationMagnitude: real("deviation_magnitude"),
    customerTolerance: real("customer_tolerance"),
    toleranceUnit: text("tolerance_unit"),
    affectedFrom: calendarDate("affected_from"),
    affectedTo: calendarDate("affected_to"),
    items: jsonb("items").$type<OotImpactAssessmentItem[]>(),
    conclusion: text("conclusion").$type<OotImpactAssessmentConclusion>(),
    correctiveActionNote: text("corrective_action_note"),
    signedBy: text("signed_by").references(() => user.id, {
      onDelete: "restrict",
    }),
    signedAt: timestamp("signed_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("oot_impact_assessment_organization_id_idx").on(table.organizationId),
    uniqueIndex("oot_impact_assessment_nc_uidx").on(table.ncId),
  ],
);

export type OotAcknowledgedVia = "email_link" | "portal_link" | "manual";

export const ootNotification = pgTable(
  "oot_notification",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    ncId: integer("nc_id")
      .notNull()
      .references(() => nonConformance.id, { onDelete: "restrict" }),
    jobId: integer("job_id")
      .notNull()
      .references(() => calibrationJob.id, { onDelete: "restrict" }),
    recallId: integer("recall_id").references(() => standardRecall.id, {
      onDelete: "set null",
    }),
    certificateNumber: text("certificate_number"),
    recipientName: text("recipient_name"),
    recipientEmail: text("recipient_email"),
    affectedScope: text("affected_scope"),
    status: text("status")
      .$type<OotNotificationStatus>()
      .default("PENDING")
      .notNull(),
    pdfR2Key: text("pdf_r2_key"),
    pdfSha256: text("pdf_sha256"),
    sentAt: timestamp("sent_at"),
    ackToken: text("ack_token")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    acknowledgedAt: timestamp("acknowledged_at"),
    acknowledgedVia: text("acknowledged_via").$type<OotAcknowledgedVia>(),
    acknowledgedNote: text("acknowledged_note"),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("oot_notification_organization_id_idx").on(table.organizationId),
    index("oot_notification_nc_id_idx").on(table.ncId),
    index("oot_notification_job_id_idx").on(table.jobId),
    index("oot_notification_status_idx").on(table.status),
    index("oot_notification_recall_id_idx").on(table.recallId),
    unique("oot_notification_recall_job_uidx").on(table.recallId, table.jobId),
  ],
);

export const ootEmailOutbox = pgTable(
  "oot_email_outbox",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    notificationId: integer("notification_id")
      .notNull()
      .references(() => ootNotification.id, { onDelete: "cascade" }),
    eventKey: text("event_key").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    attempts: integer("attempts").default(0).notNull(),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    processedAt: timestamp("processed_at"),
    deadLetterAt: timestamp("dead_letter_at"),
    claimedAt: timestamp("claimed_at"),
  },
  (table) => [
    unique("oot_email_outbox_notification_event_uidx").on(
      table.notificationId,
      table.eventKey,
    ),
    index("oot_email_outbox_pending_idx").on(
      table.createdAt,
      table.processedAt,
    ),
  ],
);

export type AssetOotImpactDecision =
  | "NO_IMPACT"
  | "IMPACT_CONTAINED"
  | "IMPACT_ESCALATED";

export const assetOotEvent = pgTable(
  "asset_oot_event",
  {
    id: serial("id").primaryKey(),
    jobId: integer("job_id")
      .notNull()
      .unique()
      .references(() => calibrationJob.id, { onDelete: "restrict" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => asset.id, { onDelete: "restrict" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    status: text("status")
      .$type<AssetOotEventStatus>()
      .default("OPEN")
      .notNull(),
    detectedAt: timestamp("detected_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("asset_oot_event_customer_status_idx").on(
      table.customerId,
      table.status,
    ),
    index("asset_oot_event_asset_id_idx").on(table.assetId),
    index("asset_oot_event_lab_org_idx").on(table.labOrganizationId),
    unique("asset_oot_event_id_org_uidx").on(table.id, table.labOrganizationId),
  ],
);

export const assetOotImpactAssessment = pgTable(
  "asset_oot_impact_assessment",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    eventId: integer("event_id")
      .notNull()
      .references(() => assetOotEvent.id, { onDelete: "cascade" }),
    decision: text("decision").$type<AssetOotImpactDecision>().notNull(),
    rationale: text("rationale").notNull(),
    affectedPeriodStart: calendarDate("affected_period_start"),
    affectedPeriodEnd: calendarDate("affected_period_end"),
    suspectProductShipped: boolean("suspect_product_shipped"),
    customerNotified: boolean("customer_notified"),
    portalUserId: text("portal_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("asset_oot_impact_assessment_event_uidx").on(table.eventId),
    index("asset_oot_impact_assessment_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.eventId, table.organizationId],
      foreignColumns: [assetOotEvent.id, assetOotEvent.labOrganizationId],
      name: "asset_oot_impact_assessment_event_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const assetOotAuditLog = pgTable(
  "asset_oot_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    eventId: integer("event_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by")
      .notNull()
      .references(() => user.id),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
  },
  (table) => [
    index("asset_oot_audit_log_event_id_idx").on(table.eventId),
    index("asset_oot_audit_log_performed_at_idx").on(table.performedAt),
    index("asset_oot_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);
