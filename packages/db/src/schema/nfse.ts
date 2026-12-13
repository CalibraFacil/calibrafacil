// Tables of the "nfse" area (the laboratory's own NFS-e). Part of the schema
// entry packages/db/src/schema.ts.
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
  NfseEnvironment,
  NfseIssRetention,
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

// =============================================================================
// NFS-e FISCAL PROFILE - what a unit declares on every DPS it issues
// =============================================================================

/**
 * The fiscal identity of a unit for the NFS-e, one row per unit (a unit that
 * declares a CNPJ is its own establishment; otherwise the organization's CNPJ
 * is the emitter). Every value is the laboratory's accountant's: nothing here
 * has a default that stands for a fiscal decision, except the environment,
 * which starts in produção restrita (the national test environment).
 *
 * `next_dps_number` is the DPS counter of (unit, series): the issue command
 * takes a number from it in the transaction that creates the NFS-e record, so
 * a retry reuses the record's number instead of taking another.
 */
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
    /** Inscrição municipal (`IM`). */
    municipalRegistration: text("municipal_registration"),
    /** IBGE code of the emitter's municipality (`cLocEmi`), 7 digits. */
    municipalityCode: text("municipality_code").notNull(),
    simplesOption: text("simples_option").$type<NfseSimplesOption>().notNull(),
    /** Only for an ME/EPP (`regApTribSN`). */
    simplesTaxRegime: text("simples_tax_regime").$type<NfseSimplesTaxRegime>(),
    specialTaxRegime: text("special_tax_regime")
      .$type<NfseSpecialTaxRegime>()
      .default("none")
      .notNull(),
    /** The wallet certificate that signs the DPS and opens the mTLS connection. */
    signingCertificateId: integer("signing_certificate_id").references(
      () => organizationSigningCertificate.id,
      { onDelete: "set null" },
    ),
    environment: text("environment")
      .$type<NfseEnvironment>()
      .default("restricted_production")
      .notNull(),
    /** Who moved the unit to production, and when (null while it never was). */
    productionEnabledAt: timestamp("production_enabled_at"),
    productionEnabledBy: text("production_enabled_by").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    /** 1 to 49999: the range of a DPS issued by an application. */
    dpsSeries: integer("dps_series").default(1).notNull(),
    nextDpsNumber: integer("next_dps_number").default(1).notNull(),
    /** Approximate tax share in basis points; null declares none. */
    approximateTaxBps: integer("approximate_tax_bps"),
    /** The service whose codes apply to billing lines without a catalog service. */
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
    // Target of the composite (id, organization) foreign keys of tenant children.
    unique("nfse_fiscal_profile_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
  ],
);

// =============================================================================
// SERVICE FISCAL CODE - the accountant's codes of one catalog service
// =============================================================================

/**
 * The fiscal codes a service is invoiced under, one row per service. A service
 * without a row cannot be invoiced: the software never fills these.
 */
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
    /** `cTribNac`: 6 digits, item + subitem + national breakdown of LC 116. */
    nationalTaxCode: text("national_tax_code").notNull(),
    /** `cTribMun`: 3 digits, when the municipality asks for it. */
    municipalTaxCode: text("municipal_tax_code"),
    /** `cNBS`: 9 digits. */
    nbsCode: text("nbs_code"),
    /** ISS rate in basis points (500 = 5%); null when the regime shows none. */
    issRateBps: integer("iss_rate_bps"),
    issRetention: text("iss_retention").$type<NfseIssRetention>().notNull(),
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

// =============================================================================
// NFS-e DOCUMENT - one service invoice of the laboratory
// =============================================================================

/** The DPS a draft will become, kept so what is sent is what was previewed. */
export type NfseDpsDraft = Record<string, unknown>;

/** One rejection message of the national system (`Codigo` + `Descricao`). */
export type NfseRejection = { code: string; message: string };

/**
 * An NFS-e of the laboratory, linked to the billing document it covers.
 *
 * `source = "issued"`: built, signed and transmitted here (step by step:
 * DRAFT, SENT, then AUTHORIZED or REJECTED). `source = "linked"`: issued
 * elsewhere (the national web emitter, the accountant) and linked by its
 * access key or its XML, so it is born AUTHORIZED.
 *
 * The status is a state machine (NFSE_DOCUMENT_MACHINE, guarded by a trigger).
 * `dps_id` is the national identity of the declaration (municipality +
 * registration + series + number): it is assigned once, when the person
 * confirms the draft, and every retry sends the same signed `dps_xml`, so the
 * national system can never be handed two declarations for one record.
 *
 * The authorised XML is the fiscal document: it lives in object storage
 * (`xml_object_key`), with its hash here. The DANFSe PDF is its picture.
 */
export const nfseDocument = pgTable(
  "nfse_document",
  {
    id: serial("id").primaryKey(),
    // Opaque id for URLs and the customer portal.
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
    /** Where it was (or will be) issued; null for a linked note of unknown origin. */
    environment: text("environment").$type<NfseEnvironment>(),
    /** `chave de acesso`, 50 characters; null until authorised. */
    accessKey: text("access_key"),
    nfseNumber: text("nfse_number"),
    dpsSeries: integer("dps_series"),
    dpsNumber: integer("dps_number"),
    /** "DPS" + municipality + registration type + registration + series + number. */
    dpsId: text("dps_id"),
    /** When the national system (or the municipality) processed the note. */
    issuedAt: timestamp("issued_at"),
    /** `dCompet`: the day of the service. */
    competenceDate: calendarDate("competence_date"),
    nationalTaxCode: text("national_tax_code"),
    description: text("description"),
    serviceAmountCents: integer("service_amount_cents"),
    netAmountCents: integer("net_amount_cents"),
    issAmountCents: integer("iss_amount_cents"),
    customerTaxId: text("customer_tax_id"),
    customerName: text("customer_name"),
    /** The draft's DPS data, frozen when the draft is prepared. */
    dpsDraft: jsonb("dps_draft").$type<NfseDpsDraft>(),
    /** The signed DPS, exactly as transmitted (and re-transmitted on a retry). */
    dpsXml: text("dps_xml"),
    xmlObjectKey: text("xml_object_key"),
    xmlSha256: text("xml_sha256"),
    pdfObjectKey: text("pdf_object_key"),
    /** When the record was last confirmed against the national system. */
    verifiedAt: timestamp("verified_at"),
    rejections: jsonb("rejections").$type<NfseRejection[]>(),
    cancelReasonCode: text("cancel_reason_code"),
    cancelReason: text("cancel_reason"),
    canceledAt: timestamp("canceled_at"),
    canceledBy: text("canceled_by").references(() => user.id, {
      onDelete: "set null",
    }),
    /** Transmissions tried so far, and what the last one failed with (transient). */
    sendAttempts: integer("send_attempts").default(0).notNull(),
    lastError: text("last_error"),
    /** Who confirmed the draft, and when. */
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
    // One record per note and per declaration in a laboratory.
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
    // Target of the composite (id, organization) foreign keys of tenant children.
    unique("nfse_document_id_org_uidx").on(table.id, table.organizationId),
  ],
);

/**
 * The billing lines an issued NFS-e covers. A billing line belongs to at most
 * one live note: `nfse_document_line_live_item_uidx` is unique on the line
 * while `released_at` is null, and a note that ends (rejected, canceled,
 * substituted) releases its lines in the transaction that moves its status.
 * That index is what makes "two notes for one billing line" impossible,
 * whatever the application does.
 */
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
    /** Set when the note ended without standing for the line any more. */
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
