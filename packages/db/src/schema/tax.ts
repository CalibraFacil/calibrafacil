import {
  pgTable,
  text,
  timestamp,
  boolean,
  foreignKey,
  index,
  unique,
  serial,
  integer,
  numeric,
} from "drizzle-orm/pg-core";
import type { TaxCategory, TaxType } from "@calibra-facil/shared/tax";
import { calendarDate } from "../calendar-date";
import { organization, user } from "./identity";
import { customer } from "./customers";
import { billingDocument } from "./finance";
import { billingDocumentItem } from "./job-links";

export const billingDocumentTaxLine = pgTable(
  "billing_document_tax_line",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    documentId: integer("document_id")
      .notNull()
      .references(() => billingDocument.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => billingDocumentItem.id, { onDelete: "cascade" }),
    taxType: text("tax_type").$type<TaxType>().notNull(),
    category: text("category").$type<TaxCategory>().notNull(),
    ratePercent: numeric("rate_percent", { precision: 7, scale: 4 }).notNull(),
    jurisdiction: text("jurisdiction"),
    baseCents: integer("base_cents").notNull(),
    taxCents: integer("tax_cents").notNull(),
    exemptionReasonCode: text("exemption_reason_code"),
    exemptionText: text("exemption_text"),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("billing_document_tax_line_org_idx").on(table.organizationId),
    index("billing_document_tax_line_document_idx").on(table.documentId),
    index("billing_document_tax_line_item_idx").on(table.itemId),
    foreignKey({
      columns: [table.documentId, table.organizationId],
      foreignColumns: [billingDocument.id, billingDocument.organizationId],
      name: "billing_document_tax_line_document_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.itemId, table.organizationId],
      foreignColumns: [
        billingDocumentItem.id,
        billingDocumentItem.organizationId,
      ],
      name: "billing_document_tax_line_item_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const organizationTaxRegistration = pgTable(
  "organization_tax_registration",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    country: text("country").notNull(),
    subdivision: text("subdivision"),
    taxType: text("tax_type").$type<TaxType>().notNull(),
    registrationNumber: text("registration_number"),
    ratePercent: numeric("rate_percent", { precision: 7, scale: 4 }),
    appliesToCalibration: boolean("applies_to_calibration")
      .default(true)
      .notNull(),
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
    index("organization_tax_registration_org_idx").on(table.organizationId),
    unique("organization_tax_registration_jurisdiction_uidx")
      .on(table.organizationId, table.country, table.subdivision, table.taxType)
      .nullsNotDistinct(),
  ],
);

export const customerTaxExemption = pgTable(
  "customer_tax_exemption",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "cascade" }),
    jurisdiction: text("jurisdiction").notNull(),
    certificateNumber: text("certificate_number").notNull(),
    reason: text("reason"),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    fileObjectKey: text("file_object_key"),
    fileName: text("file_name"),
    fileContentType: text("file_content_type"),
    fileSizeBytes: integer("file_size_bytes"),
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
    index("customer_tax_exemption_org_idx").on(table.organizationId),
    index("customer_tax_exemption_customer_idx").on(table.customerId),
    foreignKey({
      columns: [table.customerId, table.organizationId],
      foreignColumns: [customer.id, customer.labOrganizationId],
      name: "customer_tax_exemption_customer_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
