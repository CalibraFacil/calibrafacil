import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  foreignKey,
  index,
  unique,
  uniqueIndex,
  serial,
  jsonb,
  integer,
} from "drizzle-orm/pg-core";
import { calendarDate } from "../calendar-date";
import type {
  NfseDocumentSource,
  NfseDocumentStatus,
  NfseDpsDraft,
  NfseEnvironment,
  NfseIbsCbsSimplesRegime,
  NfseIssRetention,
  NfseSimplesActivity,
  NfseSimplesOption,
  NfseSimplesTaxRegime,
  NfseSpecialTaxRegime,
} from "@calibra-facil/schemas";
import {
  organization,
  organizationSigningCertificate,
  organizationUnit,
  user,
} from "./identity";
import { service } from "./catalog";
import { billingDocument } from "./finance";
import { billingDocumentItem } from "./job-links";

export const nfseFiscalProfile = pgTable(
  "nfse_fiscal_profile",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    municipalRegistration: text("municipal_registration"),
    municipalityCode: text("municipality_code").notNull(),
    simplesOption: text("simples_option").$type<NfseSimplesOption>().notNull(),
    simplesTaxRegime: text("simples_tax_regime").$type<NfseSimplesTaxRegime>(),
    ibsCbsSimplesRegime: text(
      "ibs_cbs_simples_regime",
    ).$type<NfseIbsCbsSimplesRegime>(),
    specialTaxRegime: text("special_tax_regime")
      .$type<NfseSpecialTaxRegime>()
      .default("none")
      .notNull(),
    signingCertificateId: integer("signing_certificate_id").references(
      () => organizationSigningCertificate.id,
      { onDelete: "set null" },
    ),
    environment: text("environment")
      .$type<NfseEnvironment>()
      .default("restricted_production")
      .notNull(),
    productionEnabledAt: timestamp("production_enabled_at"),
    productionEnabledBy: text("production_enabled_by").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    dpsSeries: integer("dps_series").default(1).notNull(),
    nextDpsNumber: integer("next_dps_number").default(1).notNull(),
    approximateTaxBps: integer("approximate_tax_bps"),
    fallbackServiceId: integer("fallback_service_id").references(
      () => service.id,
      { onDelete: "set null" },
    ),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("nfse_fiscal_profile_unit_uidx").on(table.unitId),
    index("nfse_fiscal_profile_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "nfse_fiscal_profile_unit_id_tenant_fk",
    }).onDelete("cascade"),
    unique("nfse_fiscal_profile_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
  ],
);

export const serviceFiscalCode = pgTable(
  "service_fiscal_code",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    serviceId: integer("service_id")
      .notNull()
      .references(() => service.id, { onDelete: "cascade" }),
    nationalTaxCode: text("national_tax_code").notNull(),
    municipalTaxCode: text("municipal_tax_code"),
    nbsCode: text("nbs_code"),
    issRateBps: integer("iss_rate_bps"),
    issRetention: text("iss_retention").$type<NfseIssRetention>().notNull(),
    simplesActivityCode: text(
      "simples_activity_code",
    ).$type<NfseSimplesActivity>(),
    ibsCbsOperationAtLab: text("ibs_cbs_operation_at_lab"),
    ibsCbsOperationOnSite: text("ibs_cbs_operation_on_site"),
    ibsCbsCst: text("ibs_cbs_cst"),
    ibsCbsClassCode: text("ibs_cbs_class_code"),
    updatedBy: text("updated_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("service_fiscal_code_service_uidx").on(table.serviceId),
    index("service_fiscal_code_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.serviceId, table.organizationId],
      foreignColumns: [service.id, service.organizationId],
      name: "service_fiscal_code_service_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export type NfseRejection = { code: string; message: string };

export const nfseDocument = pgTable(
  "nfse_document",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    billingDocumentId: integer("billing_document_id")
      .notNull()
      .references(() => billingDocument.id, { onDelete: "restrict" }),
    source: text("source").$type<NfseDocumentSource>().notNull(),
    status: text("status").$type<NfseDocumentStatus>().notNull(),
    environment: text("environment").$type<NfseEnvironment>(),
    accessKey: text("access_key"),
    nfseNumber: text("nfse_number"),
    dpsSeries: integer("dps_series"),
    dpsNumber: integer("dps_number"),
    dpsId: text("dps_id"),
    issuedAt: timestamp("issued_at"),
    competenceDate: calendarDate("competence_date"),
    nationalTaxCode: text("national_tax_code"),
    description: text("description"),
    serviceAmountCents: integer("service_amount_cents"),
    netAmountCents: integer("net_amount_cents"),
    issAmountCents: integer("iss_amount_cents"),
    customerTaxId: text("customer_tax_id"),
    customerName: text("customer_name"),
    dpsDraft: jsonb("dps_draft").$type<NfseDpsDraft>(),
    dpsXml: text("dps_xml"),
    xmlObjectKey: text("xml_object_key"),
    xmlSha256: text("xml_sha256"),
    pdfObjectKey: text("pdf_object_key"),
    verifiedAt: timestamp("verified_at"),
    signatureVerifiedAt: timestamp("signature_verified_at"),
    heldNoteAccessKey: text("held_note_access_key"),
    rejections: jsonb("rejections").$type<NfseRejection[]>(),
    cancelReasonCode: text("cancel_reason_code"),
    cancelReason: text("cancel_reason"),
    canceledAt: timestamp("canceled_at"),
    canceledBy: text("canceled_by").references(() => user.id, {
      onDelete: "set null",
    }),
    sendAttempts: integer("send_attempts").default(0).notNull(),
    lastError: text("last_error"),
    sentBy: text("sent_by").references(() => user.id, { onDelete: "set null" }),
    sentAt: timestamp("sent_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("nfse_document_org_idx").on(table.organizationId),
    index("nfse_document_billing_document_idx").on(table.billingDocumentId),
    index("nfse_document_status_idx").on(table.organizationId, table.status),
    uniqueIndex("nfse_document_org_access_key_uidx")
      .on(table.organizationId, table.accessKey)
      .where(sql`${table.accessKey} is not null`),
    uniqueIndex("nfse_document_org_dps_id_uidx")
      .on(table.organizationId, table.dpsId)
      .where(sql`${table.dpsId} is not null`),
    foreignKey({
      columns: [table.billingDocumentId, table.organizationId],
      foreignColumns: [billingDocument.id, billingDocument.organizationId],
      name: "nfse_document_billing_document_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "nfse_document_unit_id_tenant_fk",
    }).onDelete("restrict"),
    unique("nfse_document_id_org_uidx").on(table.id, table.organizationId),
  ],
);

export const nfseDocumentLine = pgTable(
  "nfse_document_line",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    nfseDocumentId: integer("nfse_document_id")
      .notNull()
      .references(() => nfseDocument.id, { onDelete: "cascade" }),
    billingDocumentItemId: integer("billing_document_item_id")
      .notNull()
      .references(() => billingDocumentItem.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    releasedAt: timestamp("released_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("nfse_document_line_document_idx").on(table.nfseDocumentId),
    index("nfse_document_line_org_idx").on(table.organizationId),
    uniqueIndex("nfse_document_line_live_item_uidx")
      .on(table.organizationId, table.billingDocumentItemId)
      .where(sql`${table.releasedAt} is null`),
    foreignKey({
      columns: [table.nfseDocumentId, table.organizationId],
      foreignColumns: [nfseDocument.id, nfseDocument.organizationId],
      name: "nfse_document_line_nfse_document_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
