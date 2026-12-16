import {
  pgTable,
  text,
  timestamp,
  boolean,
  foreignKey,
  index,
  serial,
  jsonb,
  integer,
  unique,
} from "drizzle-orm/pg-core";
import type { LegalInstrumentCategory } from "@calibra-facil/shared/country/legal-metrology-ids";
import { calendarDate } from "../calendar-date";
import { organization, organizationUnit, user } from "./identity";
import { customer } from "./customers";
import { supplier } from "./finance";

export type PartyIdentifierOwnerKind =
  | "organization"
  | "unit"
  | "customer"
  | "supplier";

export type PartyIdentifierValidationState =
  | "valid"
  | "checksum_warning"
  | "format_warning"
  | "unchecked";

export type PartyIdentifierVerification = {
  source: string;
  checkedAt: string;
  result: "valid" | "invalid" | "unavailable";
  reference?: string | null;
};

export const partyIdentifier = pgTable(
  "party_identifier",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    ownerKind: text("owner_kind").$type<PartyIdentifierOwnerKind>().notNull(),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "cascade",
    }),
    customerId: integer("customer_id").references(() => customer.id, {
      onDelete: "cascade",
    }),
    supplierId: integer("supplier_id").references(() => supplier.id, {
      onDelete: "cascade",
    }),
    scheme: text("scheme").notNull(),
    value: text("value").notNull(),
    display: text("display").notNull(),
    issuingCountry: text("issuing_country"),
    isPrimary: boolean("is_primary").default(false).notNull(),
    validationState: text("validation_state")
      .$type<PartyIdentifierValidationState>()
      .notNull(),
    verification: jsonb("verification").$type<PartyIdentifierVerification>(),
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
    index("party_identifier_org_idx").on(table.organizationId),
    index("party_identifier_org_value_idx").on(
      table.organizationId,
      table.value,
    ),
    index("party_identifier_unit_idx").on(table.unitId),
    index("party_identifier_customer_idx").on(table.customerId),
    index("party_identifier_supplier_idx").on(table.supplierId),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "party_identifier_unit_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.customerId, table.organizationId],
      foreignColumns: [customer.id, customer.labOrganizationId],
      name: "party_identifier_customer_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.supplierId, table.organizationId],
      foreignColumns: [supplier.id, supplier.organizationId],
      name: "party_identifier_supplier_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const legalMetrologyAuthorization = pgTable(
  "legal_metrology_authorization",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "cascade",
    }),
    kind: text("kind").notNull(),
    authority: text("authority"),
    number: text("number").notNull(),
    region: text("region"),
    instrumentCategories: jsonb("instrument_categories")
      .$type<LegalInstrumentCategory[]>()
      .default([])
      .notNull(),
    scopeDescription: text("scope_description"),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    capabilities: jsonb("capabilities").$type<string[]>().default([]).notNull(),
    markSupply: jsonb("mark_supply")
      .$type<Partial<Record<string, string>>>()
      .default({})
      .notNull(),
    notes: text("notes"),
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
    index("legal_metrology_authorization_org_idx").on(table.organizationId),
    index("legal_metrology_authorization_unit_idx").on(table.unitId),
    unique("legal_metrology_authorization_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "legal_metrology_authorization_unit_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const laboratoryAccreditation = pgTable(
  "laboratory_accreditation",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "cascade",
    }),
    bodyCode: text("body_code"),
    bodyName: text("body_name"),
    number: text("number").notNull(),
    scopeLabel: text("scope_label"),
    grantedAt: calendarDate("granted_at"),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    active: boolean("active").default(true).notNull(),
    position: integer("position").default(0).notNull(),
    scopeUrl: text("scope_url"),
    markImageKey: text("mark_image_key"),
    markImageContentType: text("mark_image_content_type"),
    combinedMarkImageKey: text("combined_mark_image_key"),
    combinedMarkImageContentType: text("combined_mark_image_content_type"),
    combinedMarkAuthorized: boolean("combined_mark_authorized")
      .default(false)
      .notNull(),
    markOnLabels: boolean("mark_on_labels").default(false).notNull(),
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
    index("laboratory_accreditation_org_idx").on(table.organizationId),
    index("laboratory_accreditation_unit_idx").on(table.unitId),
    unique("laboratory_accreditation_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "laboratory_accreditation_unit_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
