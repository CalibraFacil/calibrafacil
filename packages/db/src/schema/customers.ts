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
import type {
  CustomerTaxTreatment,
  PartyKind,
} from "@calibra-facil/shared/tax";
import { organization, portalUser, user } from "./identity";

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
    authOrganizationId: text("auth_organization_id").references(
      () => organization.id,
      { onDelete: "cascade" },
    ),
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
    partyKind: text("party_kind").$type<PartyKind>(),
    taxTreatment: text("tax_treatment")
      .$type<CustomerTaxTreatment>()
      .default("auto")
      .notNull(),
    taxExemptionReason: text("tax_exemption_reason"),
    buyerReference: text("buyer_reference"),
    einvoiceEndpoint: text("einvoice_endpoint"),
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
    authOrganizationId: text("auth_organization_id").references(
      () => organization.id,
      { onDelete: "cascade" },
    ),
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

export type CustomerPortalAccessStatus = "active" | "revoked";

export const customerPortalAccess = pgTable(
  "customer_portal_access",
  {
    id: serial("id").primaryKey(),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerId: integer("customer_id").references(() => customer.id, {
      onDelete: "cascade",
    }),
    customerGroupId: integer("customer_group_id").references(
      () => customerGroup.id,
      { onDelete: "cascade" },
    ),
    portalUserId: text("portal_user_id")
      .notNull()
      .references(() => portalUser.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<CustomerPortalAccessStatus>()
      .default("active")
      .notNull(),
    invitedByUserId: text("invited_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    invitedAt: timestamp("invited_at").defaultNow().notNull(),
    acceptedAt: timestamp("accepted_at"),
    revokedAt: timestamp("revoked_at"),
    revokedByUserId: text("revoked_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("customer_portal_access_lab_org_idx").on(table.labOrganizationId),
    index("customer_portal_access_portal_user_idx").on(table.portalUserId),
    index("customer_portal_access_customer_idx").on(table.customerId),
    index("customer_portal_access_group_idx").on(table.customerGroupId),
  ],
);

export type PortalInvitationStatus =
  | "pending"
  | "accepted"
  | "cancelled"
  | "expired";

export const portalInvitation = pgTable(
  "portal_invitation",
  {
    id: text("id").primaryKey(),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerId: integer("customer_id").references(() => customer.id, {
      onDelete: "cascade",
    }),
    customerGroupId: integer("customer_group_id").references(
      () => customerGroup.id,
      { onDelete: "cascade" },
    ),
    email: text("email").notNull(),
    status: text("status")
      .$type<PortalInvitationStatus>()
      .default("pending")
      .notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    invitedByUserId: text("invited_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    acceptedPortalUserId: text("accepted_portal_user_id").references(
      () => portalUser.id,
      { onDelete: "set null" },
    ),
    acceptedAt: timestamp("accepted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("portal_invitation_lab_org_idx").on(table.labOrganizationId),
    index("portal_invitation_email_idx").on(table.email),
    index("portal_invitation_customer_idx").on(table.customerId),
    index("portal_invitation_group_idx").on(table.customerGroupId),
  ],
);

export const portalSession = pgTable(
  "portal_session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => portalUser.id, { onDelete: "cascade" }),
    activeAccessId: integer("active_access_id").references(
      () => customerPortalAccess.id,
      { onDelete: "set null" },
    ),
  },
  (table) => [
    index("portal_session_user_id_idx").on(table.userId),
    index("portal_session_expires_at_idx").on(table.expiresAt),
  ],
);
