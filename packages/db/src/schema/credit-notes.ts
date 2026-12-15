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
  numeric,
} from "drizzle-orm/pg-core";
import type {
  BillingCreditNoteStatus,
  CreditNoteReasonCode,
  CreditNoteScope,
} from "@calibra-facil/shared";
import type { CreditNoteInstrument } from "@calibra-facil/shared/country/credit-notes";
import type {
  BillingLegalMentionSnapshot,
  BillingPartySnapshot,
  TaxCategory,
  TaxTreatment,
  TaxType,
} from "@calibra-facil/shared/tax";
import { calendarDate } from "../calendar-date";
import { organization, organizationUnit, user } from "./identity";
import { customer } from "./customers";
import { billingDocument } from "./finance";
import { billingDocumentItem } from "./job-links";

export const billingCreditNote = pgTable(
  "billing_credit_note",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    documentId: integer("document_id")
      .notNull()
      .references(() => billingDocument.id, { onDelete: "restrict" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    creditNoteNumber: text("credit_note_number"),
    series: text("series").notNull(),
    instrument: text("instrument").$type<CreditNoteInstrument>().notNull(),
    status: text("status")
      .$type<BillingCreditNoteStatus>()
      .default("DRAFT")
      .notNull(),
    scope: text("scope").$type<CreditNoteScope>().notNull(),
    reasonCode: text("reason_code").$type<CreditNoteReasonCode>().notNull(),
    reason: text("reason").notNull(),
    issueDate: calendarDate("issue_date"),
    currency: text("currency").notNull(),
    subtotalCents: integer("subtotal_cents").notNull(),
    discountCents: integer("discount_cents").default(0).notNull(),
    taxCents: integer("tax_cents").default(0).notNull(),
    totalCents: integer("total_cents").notNull(),
    taxTreatment: text("tax_treatment")
      .$type<TaxTreatment>()
      .default("none")
      .notNull(),
    taxJurisdiction: text("tax_jurisdiction"),
    taxCurrency: text("tax_currency"),
    taxCurrencyRate: numeric("tax_currency_rate", { precision: 24, scale: 10 }),
    taxCurrencyRateSource: text("tax_currency_rate_source"),
    taxCurrencyTaxCents: integer("tax_currency_tax_cents"),
    sellerSnapshot: jsonb("seller_snapshot").$type<BillingPartySnapshot>(),
    buyerSnapshot: jsonb("buyer_snapshot").$type<BillingPartySnapshot>(),
    legalMentions: jsonb("legal_mentions")
      .$type<BillingLegalMentionSnapshot[]>()
      .default([])
      .notNull(),
    buyerReference: text("buyer_reference"),
    purchaseOrderReference: text("purchase_order_reference"),
    notes: text("notes"),
    issuedBy: text("issued_by").references(() => user.id, {
      onDelete: "set null",
    }),
    voidedBy: text("voided_by").references(() => user.id, {
      onDelete: "set null",
    }),
    voidReason: text("void_reason"),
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
    index("billing_credit_note_org_idx").on(table.organizationId),
    index("billing_credit_note_document_idx").on(table.documentId),
    index("billing_credit_note_customer_idx").on(table.customerId),
    index("billing_credit_note_unit_idx").on(table.unitId),
    index("billing_credit_note_status_idx").on(table.status),
    uniqueIndex("billing_credit_note_org_number_uidx").on(
      table.organizationId,
      table.creditNoteNumber,
    ),
    unique("billing_credit_note_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.documentId, table.organizationId],
      foreignColumns: [billingDocument.id, billingDocument.organizationId],
      name: "billing_credit_note_document_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.customerId, table.organizationId],
      foreignColumns: [customer.id, customer.labOrganizationId],
      name: "billing_credit_note_customer_id_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export const billingCreditNoteItem = pgTable(
  "billing_credit_note_item",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    creditNoteId: integer("credit_note_id")
      .notNull()
      .references(() => billingCreditNote.id, { onDelete: "cascade" }),
    originalItemId: integer("original_item_id")
      .notNull()
      .references(() => billingDocumentItem.id, { onDelete: "restrict" }),
    description: text("description").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    totalCents: integer("total_cents").notNull(),
    creditedQuantity: integer("credited_quantity").default(0).notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("billing_credit_note_item_org_idx").on(table.organizationId),
    index("billing_credit_note_item_credit_note_idx").on(table.creditNoteId),
    index("billing_credit_note_item_original_item_idx").on(
      table.originalItemId,
    ),
    unique("billing_credit_note_item_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.creditNoteId, table.organizationId],
      foreignColumns: [billingCreditNote.id, billingCreditNote.organizationId],
      name: "billing_credit_note_item_credit_note_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.originalItemId, table.organizationId],
      foreignColumns: [
        billingDocumentItem.id,
        billingDocumentItem.organizationId,
      ],
      name: "billing_credit_note_item_original_item_id_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export const billingCreditNoteTaxLine = pgTable(
  "billing_credit_note_tax_line",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    creditNoteId: integer("credit_note_id")
      .notNull()
      .references(() => billingCreditNote.id, { onDelete: "cascade" }),
    itemId: integer("item_id")
      .notNull()
      .references(() => billingCreditNoteItem.id, { onDelete: "cascade" }),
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
    index("billing_credit_note_tax_line_org_idx").on(table.organizationId),
    index("billing_credit_note_tax_line_credit_note_idx").on(
      table.creditNoteId,
    ),
    index("billing_credit_note_tax_line_item_idx").on(table.itemId),
    foreignKey({
      columns: [table.creditNoteId, table.organizationId],
      foreignColumns: [billingCreditNote.id, billingCreditNote.organizationId],
      name: "billing_credit_note_tax_line_credit_note_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.itemId, table.organizationId],
      foreignColumns: [
        billingCreditNoteItem.id,
        billingCreditNoteItem.organizationId,
      ],
      name: "billing_credit_note_tax_line_item_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
