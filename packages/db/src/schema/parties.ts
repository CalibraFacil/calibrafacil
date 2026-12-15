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
} from "drizzle-orm/pg-core";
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
      .$type<string[]>()
      .default([])
      .notNull(),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    capabilities: jsonb("capabilities").$type<string[]>().default([]).notNull(),
    sealIdentifiers: jsonb("seal_identifiers")
      .$type<string[]>()
      .default([])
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
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "legal_metrology_authorization_unit_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
