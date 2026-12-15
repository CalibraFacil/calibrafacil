import { sql } from "drizzle-orm";
import {
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import type {
  DataSubjectKind,
  DataSubjectRequestKind,
  DataSubjectRequestStatus,
  LegalHoldStatus,
  LegalHoldSubjectKind,
  MarketingConsentBasis,
  MarketingConsentSource,
  MarketingConsentStatus,
  RetentionRecordClass,
} from "@calibra-facil/shared/country/privacy";
import { organization, user } from "./identity";
import { customer } from "./customers";

export const customerContact = pgTable(
  "customer_contact",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique("customer_contact_public_id_unique")
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "cascade" }),
    name: text("name"),
    email: text("email"),
    phone: text("phone"),
    jobTitle: text("job_title"),
    isPrimary: boolean("is_primary").default(false).notNull(),
    marketingStatus: text("marketing_status").$type<MarketingConsentStatus>(),
    marketingBasis: text("marketing_basis").$type<MarketingConsentBasis>(),
    marketingRecordedAt: timestamp("marketing_recorded_at"),
    lastActivityAt: timestamp("last_activity_at").defaultNow().notNull(),
    anonymisedAt: timestamp("anonymised_at"),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("customer_contact_org_idx").on(table.organizationId),
    index("customer_contact_customer_idx").on(table.customerId),
    index("customer_contact_email_idx").on(table.email),
    unique("customer_contact_id_org_uidx").on(table.id, table.organizationId),
    foreignKey({
      columns: [table.customerId, table.organizationId],
      foreignColumns: [customer.id, customer.labOrganizationId],
      name: "customer_contact_customer_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const customerContactConsent = pgTable(
  "customer_contact_consent",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    contactId: integer("contact_id")
      .notNull()
      .references(() => customerContact.id, { onDelete: "cascade" }),
    status: text("status").$type<MarketingConsentStatus>().notNull(),
    basis: text("basis").$type<MarketingConsentBasis>(),
    source: text("source").$type<MarketingConsentSource>().notNull(),
    sourceDetail: text("source_detail"),
    recordedAt: timestamp("recorded_at").defaultNow().notNull(),
    recordedByUserId: text("recorded_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("customer_contact_consent_org_idx").on(table.organizationId),
    index("customer_contact_consent_contact_idx").on(
      table.contactId,
      table.recordedAt,
    ),
    foreignKey({
      columns: [table.contactId, table.organizationId],
      foreignColumns: [customerContact.id, customerContact.organizationId],
      name: "customer_contact_consent_contact_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const legalHold = pgTable(
  "legal_hold",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    subjectKind: text("subject_kind").$type<LegalHoldSubjectKind>().notNull(),
    subjectId: text("subject_id").notNull(),
    reason: text("reason").notNull(),
    status: text("status")
      .$type<LegalHoldStatus>()
      .default("active")
      .notNull(),
    placedByUserId: text("placed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    placedAt: timestamp("placed_at").defaultNow().notNull(),
    releasedAt: timestamp("released_at"),
    releasedByUserId: text("released_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    releaseReason: text("release_reason"),
  },
  (table) => [
    index("legal_hold_org_idx").on(table.organizationId),
    index("legal_hold_subject_idx").on(
      table.organizationId,
      table.subjectKind,
      table.subjectId,
    ),
  ],
);

export type DataSubjectRequestKeptItem = {
  record: string;
  count: number;
  reason: string;
};

export type DataSubjectRequestOutcome = {
  erased: { record: string; count: number }[];
  kept: DataSubjectRequestKeptItem[];
  exported?: { record: string; count: number }[];
};

export const dataSubjectRequest = pgTable(
  "data_subject_request",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique("data_subject_request_public_id_unique")
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    kind: text("kind").$type<DataSubjectRequestKind>().notNull(),
    subjectKind: text("subject_kind").$type<DataSubjectKind>().notNull(),
    subjectId: text("subject_id").notNull(),
    channel: text("channel"),
    notes: text("notes"),
    status: text("status")
      .$type<DataSubjectRequestStatus>()
      .default("received")
      .notNull(),
    receivedAt: timestamp("received_at").defaultNow().notNull(),
    dueAt: timestamp("due_at").notNull(),
    completedAt: timestamp("completed_at"),
    rejectedAt: timestamp("rejected_at"),
    rejectionReason: text("rejection_reason"),
    outcome: jsonb("outcome").$type<DataSubjectRequestOutcome>(),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    handledByUserId: text("handled_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("data_subject_request_org_status_idx").on(
      table.organizationId,
      table.status,
    ),
  ],
);

export const retentionPolicy = pgTable(
  "retention_policy",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    recordClass: text("record_class").$type<RetentionRecordClass>().notNull(),
    years: integer("years"),
    sweepEnabled: boolean("sweep_enabled").default(false).notNull(),
    updatedByUserId: text("updated_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    unique("retention_policy_org_class_uidx").on(
      table.organizationId,
      table.recordClass,
    ),
  ],
);

export type RetentionSweepClassSummary = {
  recordClass: RetentionRecordClass;
  years: number;
  dueBefore: string;
  due: number;
  held: number;
  anonymised: number;
  deleted: number;
  action: "report" | "anonymise" | "delete";
  applied: boolean;
};

export type RetentionSweepSummary = {
  classes: RetentionSweepClassSummary[];
};

export const retentionSweepRun = pgTable(
  "retention_sweep_run",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    mode: text("mode").$type<"report" | "apply">().notNull(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at").defaultNow().notNull(),
    summary: jsonb("summary").$type<RetentionSweepSummary>().notNull(),
    triggeredByUserId: text("triggered_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("retention_sweep_run_org_started_idx").on(
      table.organizationId,
      table.startedAt,
    ),
  ],
);
