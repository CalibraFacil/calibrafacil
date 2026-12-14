import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  index,
  serial,
  jsonb,
  integer,
  unique,
} from "drizzle-orm/pg-core";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import { organization, user } from "./identity";

export type CustomerAddress = {
  cep?: string;
  number?: string;
  street?: string;
  complement?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  country?: string;
  unit?: string;
  locality?: string;
  cityCode?: string;
  subdivision?: string;
  postalCode?: string;
  addressLanguage?: "nl" | "fr" | "de";
};

export type CustomerCompliance = {
  qualificationStatus: "pending" | "qualified" | "suspended" | "expired";
  qualificationDate?: string;
  qualificationExpiresAt?: string;
  contractAgreementId?: number;
  contractNumber?: string;
  contractSignedAt?: string;
  contractExpiresAt?: string;
  qualityRequirementsAcknowledged: boolean;
  qualityRequirementsAcknowledgedAt?: string;
  notes?: string;
};

export const customer = pgTable(
  "customer",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    name: text("name").notNull(),
    tradeName: text("trade_name"),
    taxId: text("tax_id"),
    country: text("country"),
    email: text("email"),
    phone: text("phone"),
    address: jsonb("address").$type<CustomerAddress>(),
    authOrganizationId: text("auth_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    groupId: integer("group_id").references(() => customerGroup.id, {
      onDelete: "set null",
    }),
    compliance: jsonb("compliance").$type<CustomerCompliance>(),
    internalNotes: text("internal_notes"),
    certificateLanguage: text(
      "certificate_language",
    ).$type<CertificateLanguage>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("customer_auth_org_id_idx").on(table.authOrganizationId),
    index("customer_lab_org_id_idx").on(table.labOrganizationId),
    index("customer_group_id_idx").on(table.groupId),
    unique("customer_id_lab_org_uidx").on(table.id, table.labOrganizationId),
  ],
);

export const customerGroup = pgTable(
  "customer_group",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    name: text("name").notNull(),
    authOrganizationId: text("auth_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("customer_group_auth_org_id_idx").on(table.authOrganizationId),
    index("customer_group_lab_org_id_idx").on(table.labOrganizationId),
  ],
);

export const customerAuditLog = pgTable(
  "customer_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    customerId: serial("customer_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by")
      .notNull()
      .references(() => user.id),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    reason: text("reason"),
  },
  (table) => [
    index("customer_audit_log_customer_id_idx").on(table.customerId),
    index("customer_audit_log_performed_at_idx").on(table.performedAt),
    index("customer_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);
