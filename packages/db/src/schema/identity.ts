import type {
  OrganizationEmailDomainKeyStatus,
  OrganizationEmailDomainStatus,
  OrganizationUnitStatus,
  OrganizationStatus,
} from "@calibra-facil/schemas/machines";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  unique,
  uniqueIndex,
  serial,
  jsonb,
  integer,
} from "drizzle-orm/pg-core";
import { calendarDate } from "../calendar-date";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  role: text("role").default("user").notNull(),
  banned: boolean("banned").default(false).notNull(),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const session = pgTable(
  "session",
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
      .references(() => user.id, { onDelete: "cascade" }),
    activeOrganizationId: text("active_organization_id"),
    ssoOrganizationId: text("sso_organization_id"),
    impersonatedBy: text("impersonated_by").references(() => user.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("session_userId_idx").on(table.userId),
    index("session_expires_at_idx").on(table.expiresAt),
  ],
);

export const portalUser = pgTable("portal_user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at")
    .defaultNow()
    .$onUpdate(() => /* @__PURE__ */ new Date())
    .notNull(),
});

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("account_userId_idx").on(table.userId),
    uniqueIndex("account_provider_account_uidx").on(
      table.providerId,
      table.accountId,
    ),
  ],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("verification_identifier_idx").on(table.identifier),
    index("verification_expires_at_idx").on(table.expiresAt),
  ],
);

export const portalVerification = pgTable(
  "portal_verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("portal_verification_identifier_idx").on(table.identifier),
    index("portal_verification_expires_at_idx").on(table.expiresAt),
  ],
);

export const passkey = pgTable(
  "passkey",
  {
    id: text("id").primaryKey(),
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    credentialID: text("credential_id").notNull(),
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    aaguid: text("aaguid"),
  },
  (table) => [
    index("passkey_user_id_idx").on(table.userId),
    uniqueIndex("passkey_credential_id_uidx").on(table.credentialID),
  ],
);

export const organization = pgTable(
  "organization",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    logo: text("logo"),
    createdAt: timestamp("created_at").notNull(),
    metadata: text("metadata"),
    type: text("type").default("LAB"),
    status: text("status")
      .$type<OrganizationStatus>()
      .default("ACTIVE")
      .notNull(),
    suspendedAt: timestamp("suspended_at"),
    suspensionReason: text("suspension_reason"),
    deletionScheduledAt: timestamp("deletion_scheduled_at"),
    cnpj: text("cnpj"),
    accreditationNumber: text("accreditation_number"),
    accreditationBodyCode: text("accreditation_body_code"),
    accreditationBody: text("accreditation_body"),
    accreditationActive: boolean("accreditation_active")
      .default(false)
      .notNull(),
    accreditationValidFrom: calendarDate("accreditation_valid_from"),
    accreditationValidUntil: calendarDate("accreditation_valid_until"),
    certificateLanguage: text("certificate_language")
      .$type<CertificateLanguage>()
      .default("pt-BR")
      .notNull(),
    paperSize: text("paper_size").$type<"A4" | "Letter">(),
    signingProfile: text("signing_profile").$type<
      | "icp_brasil"
      | "eu_seal_qualified_certificate"
      | "pades_advanced"
      | "named_release"
      | "esign_simple"
    >(),
    signingTsaUrl: text("signing_tsa_url"),
    permissionariaAuthorizationNumber: text(
      "permissionaria_authorization_number",
    ),
    permissionariaAuthorizationState: text(
      "permissionaria_authorization_state",
    ),
    street: text("street"),
    number: text("number"),
    complement: text("complement"),
    neighbourhood: text("neighbourhood"),
    city: text("city"),
    state: text("state"),
    cep: text("cep"),
    country: text("country"),
    countryConfirmed: boolean("country_confirmed").default(false).notNull(),
    enabledModules: jsonb("enabled_modules")
      .$type<string[]>()
      .default([])
      .notNull(),
    postalCode: text("postal_code"),
    subdivision: text("subdivision"),
    locality: text("locality"),
    cityCode: text("city_code"),
    unitDetail: text("unit_detail"),
    phone: text("phone"),
    email: text("email"),
    website: text("website"),
    currency: text("currency").default("BRL").notNull(),
    billingMentions: jsonb("billing_mentions")
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    paymentIban: text("payment_iban"),
    paymentBic: text("payment_bic"),
    paymentAccountName: text("payment_account_name"),
    einvoiceEndpoint: text("einvoice_endpoint"),
    technicalManagerName: text("technical_manager_name"),
    technicalManagerTitle: text("technical_manager_title"),
    timeZone: text("time_zone").default("America/Sao_Paulo").notNull(),
    deletedAt: timestamp("deleted_at"),
    deletedBy: text("deleted_by").references(() => user.id, {
      onDelete: "set null",
    }),
    deletionReason: text("deletion_reason"),
    retentionYears: integer("retention_years").default(10).notNull(),
    legalHold: boolean("legal_hold").default(false).notNull(),
    legalHoldReason: text("legal_hold_reason"),
    privacyOfficerName: text("privacy_officer_name"),
    privacyOfficerTitle: text("privacy_officer_title"),
    privacyOfficerEmail: text("privacy_officer_email"),
    privacyOfficerPhone: text("privacy_officer_phone"),
    privacyNotice: text("privacy_notice"),
    privacyNoticeUpdatedAt: timestamp("privacy_notice_updated_at"),
  },
  (table) => [uniqueIndex("organization_slug_uidx").on(table.slug)],
);

export type CertificateSequenceResetScope =
  | "never"
  | "year"
  | "month"
  | "project";

export type CertificateNumberingConfig = {
  labCode: string;
  projectCode?: string | null;
  numberTemplate: string;
  certificateNameTemplate: string;
  sequence: {
    resetScope: CertificateSequenceResetScope;
    startAt: number;
    increment: number;
    padding: number;
  };
};

export const certificateNumberingProfile = pgTable(
  "certificate_numbering_profile",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").default("Padrao").notNull(),
    config: jsonb("config").$type<CertificateNumberingConfig>().notNull(),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    updatedBy: text("updated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("certificate_numbering_profile_org_uidx").on(
      table.organizationId,
    ),
  ],
);

export const certificateNumberingSequence = pgTable(
  "certificate_numbering_sequence",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    profileId: integer("profile_id")
      .notNull()
      .references(() => certificateNumberingProfile.id, {
        onDelete: "restrict",
      }),
    sequenceKey: text("sequence_key").notNull(),
    currentValue: integer("current_value").default(0).notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("certificate_numbering_sequence_uidx").on(
      table.organizationId,
      table.profileId,
      table.sequenceKey,
    ),
  ],
);

export const certificateNumberingAuditLog = pgTable(
  "certificate_numbering_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    profileId: integer("profile_id").references(
      () => certificateNumberingProfile.id,
      { onDelete: "set null" },
    ),
    action: text("action").notNull(),
    changes: jsonb("changes").$type<Record<string, unknown>>(),
    performedBy: text("performed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ipAddress: text("ip_address"),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
  },
  (table) => [
    index("certificate_numbering_audit_org_idx").on(table.organizationId),
    index("certificate_numbering_audit_profile_idx").on(table.profileId),
  ],
);

export const member = pgTable(
  "member",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    role: text("role").default("member").notNull(),
    createdAt: timestamp("created_at").notNull(),
  },
  (table) => [
    index("member_organizationId_idx").on(table.organizationId),
    index("member_userId_idx").on(table.userId),
    uniqueIndex("member_organization_user_uidx").on(
      table.organizationId,
      table.userId,
    ),
  ],
);

export type MemberUnitRole = "member" | "technician" | "unit_admin";

export const organizationUnit = pgTable(
  "organization_unit",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    status: text("status")
      .$type<OrganizationUnitStatus>()
      .default("ACTIVE")
      .notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    requireSignature: boolean("require_signature").default(false).notNull(),
    unsignedIssuanceReason: text("unsigned_issuance_reason"),
    unsignedIssuanceSetBy: text("unsigned_issuance_set_by").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    unsignedIssuanceSetAt: timestamp("unsigned_issuance_set_at"),
    legalName: text("legal_name"),
    cnpj: text("cnpj"),
    street: text("street"),
    number: text("number"),
    complement: text("complement"),
    neighbourhood: text("neighbourhood"),
    city: text("city"),
    state: text("state"),
    cep: text("cep"),
    country: text("country"),
    postalCode: text("postal_code"),
    subdivision: text("subdivision"),
    locality: text("locality"),
    cityCode: text("city_code"),
    unitDetail: text("unit_detail"),
    createdBy: text("created_by").references(() => user.id, {
      onDelete: "set null",
    }),
    archivedAt: timestamp("archived_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("organization_unit_org_id_idx").on(table.organizationId),
    index("organization_unit_status_idx").on(table.status),
    uniqueIndex("organization_unit_org_slug_uidx").on(
      table.organizationId,
      table.slug,
    ),
    unique("organization_unit_id_org_uidx").on(table.id, table.organizationId),
  ],
);

export const memberUnitAssignment = pgTable(
  "member_unit_assignment",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    role: text("role").$type<MemberUnitRole>().default("member").notNull(),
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
    index("member_unit_assignment_org_id_idx").on(table.organizationId),
    index("member_unit_assignment_member_id_idx").on(table.memberId),
    index("member_unit_assignment_unit_id_idx").on(table.unitId),
    unique("member_unit_assignment_member_unit_unique").on(
      table.memberId,
      table.unitId,
    ),
  ],
);

export const organizationEventLog = pgTable(
  "organization_event_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "set null",
    }),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    actorMemberId: text("actor_member_id").references(() => member.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("organization_event_log_org_id_idx").on(table.organizationId),
    index("organization_event_log_unit_id_idx").on(table.unitId),
    index("organization_event_log_action_idx").on(table.action),
    index("organization_event_log_created_at_idx").on(table.createdAt),
  ],
);

export const platformEventLog = pgTable(
  "platform_event_log",
  {
    id: serial("id").primaryKey(),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    targetUserId: text("target_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("platform_event_log_action_idx").on(table.action),
    index("platform_event_log_actor_user_idx").on(table.actorUserId),
    index("platform_event_log_target_user_idx").on(table.targetUserId),
    index("platform_event_log_created_at_idx").on(table.createdAt),
  ],
);

export const invitation = pgTable(
  "invitation",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: text("role"),
    status: text("status").default("pending").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    inviterId: text("inviter_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    index("invitation_organizationId_idx").on(table.organizationId),
    index("invitation_email_idx").on(table.email),
  ],
);

export type LabAccountSetupTokenPurpose = "owner_claim" | "member_invite_claim";

export const labAccountSetupToken = pgTable(
  "lab_account_setup_token",
  {
    id: text("id").primaryKey(),
    secretHash: text("secret_hash").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    invitationId: text("invitation_id").references(() => invitation.id, {
      onDelete: "cascade",
    }),
    email: text("email").notNull(),
    purpose: text("purpose").$type<LabAccountSetupTokenPurpose>().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    consumedAt: timestamp("consumed_at"),
    enrollmentClosedAt: timestamp("enrollment_closed_at"),
    supersededAt: timestamp("superseded_at"),
    createdByUserId: text("created_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    source: text("source").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("lab_account_setup_token_user_idx").on(table.userId),
    index("lab_account_setup_token_org_idx").on(table.organizationId),
    index("lab_account_setup_token_invitation_idx").on(table.invitationId),
    index("lab_account_setup_token_expires_idx").on(table.expiresAt),
    index("lab_account_setup_token_consumed_idx").on(table.consumedAt),
  ],
);

export const ssoProvider = pgTable(
  "sso_provider",
  {
    id: text("id").primaryKey(),
    issuer: text("issuer").notNull(),
    oidcConfig: text("oidc_config"),
    samlConfig: text("saml_config"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull().unique(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, {
        onDelete: "cascade",
      }),
    domain: text("domain").notNull(),
    domainVerified: boolean("domain_verified").default(false),
  },
  (table) => [
    index("sso_provider_user_id_idx").on(table.userId),
    index("sso_provider_org_id_idx").on(table.organizationId),
    uniqueIndex("sso_provider_org_id_uidx").on(table.organizationId),
  ],
);

export const organizationCustomDomain = pgTable(
  "organization_custom_domain",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    hostname: text("hostname").notNull().unique(),
    verificationToken: text("verification_token").notNull(),
    verifiedAt: timestamp("verified_at"),
    activatedAt: timestamp("activated_at"),
    lastVerifiedAt: timestamp("last_verified_at"),
    isActive: boolean("is_active").default(false).notNull(),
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
    uniqueIndex("org_custom_domain_org_uidx").on(table.organizationId),
    uniqueIndex("org_custom_domain_hostname_uidx").on(table.hostname),
    index("org_custom_domain_active_idx").on(table.isActive),
  ],
);

export type OrganizationEmailDomainMode = "byok" | "managed";

export const organizationEmailDomain = pgTable(
  "organization_email_domain",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    mode: text("mode")
      .$type<OrganizationEmailDomainMode>()
      .default("managed")
      .notNull(),
    hostname: text("hostname").notNull(),
    resendDomainId: text("resend_domain_id").notNull(),
    resendApiKeyEncrypted: text("resend_api_key_encrypted"),
    resendApiKeyIv: text("resend_api_key_iv"),
    resendApiKeyLast4: text("resend_api_key_last4"),
    fromAddress: text("from_address").notNull(),
    dnsRecords: jsonb("dns_records").$type<Record<string, unknown>[]>(),
    status: text("status")
      .$type<OrganizationEmailDomainStatus>()
      .default("pending")
      .notNull(),
    verifiedAt: timestamp("verified_at"),
    lastVerifiedAt: timestamp("last_verified_at"),
    activatedAt: timestamp("activated_at"),
    isActive: boolean("is_active").default(false).notNull(),
    keyStatus: text("key_status")
      .$type<OrganizationEmailDomainKeyStatus>()
      .default("ok")
      .notNull(),
    keyLastError: text("key_last_error"),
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
    uniqueIndex("org_email_domain_org_uidx").on(table.organizationId),
    uniqueIndex("org_email_domain_hostname_uidx").on(table.hostname),
    index("org_email_domain_active_idx").on(table.isActive),
  ],
);

export const organizationApiKey = pgTable(
  "organization_api_key",
  {
    id: text("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    keyPrefix: text("key_prefix").notNull(),
    keyHash: text("key_hash").notNull().unique(),
    scopes: jsonb("scopes").$type<string[]>().default([]).notNull(),
    lastUsedAt: timestamp("last_used_at"),
    lastUsedIp: text("last_used_ip"),
    expiresAt: timestamp("expires_at"),
    allowedIps: jsonb("allowed_ips").$type<string[]>(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    revokedAt: timestamp("revoked_at"),
    revokedBy: text("revoked_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("organization_api_key_org_id_idx").on(table.organizationId),
    uniqueIndex("organization_api_key_hash_uidx").on(table.keyHash),
  ],
);

export const organizationApiKeyAuditLog = pgTable(
  "organization_api_key_audit_log",
  {
    id: serial("id").primaryKey(),
    apiKeyId: text("api_key_id").notNull(),
    organizationId: text("organization_id").notNull(),
    action: text("action").notNull(),
    performedBy: text("performed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ipAddress: text("ip_address"),
    details: jsonb("details").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("organization_api_key_audit_log_key_idx").on(table.apiKeyId),
    index("organization_api_key_audit_log_org_idx").on(table.organizationId),
  ],
);

export const organizationSigningCertificate = pgTable(
  "organization_signing_certificate",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    serialNumber: text("serial_number").notNull(),
    issuerCn: text("issuer_cn").notNull(),
    subjectCn: text("subject_cn").notNull(),
    subjectCpfCnpj: text("subject_cpf_cnpj"),
    subjectIdentifier: jsonb("subject_identifier").$type<{
      scheme: string;
      value: string;
      country?: string | null;
    }>(),
    signingProfile: text("signing_profile").$type<
      "icp_brasil" | "eu_seal_qualified_certificate" | "pades_advanced"
    >(),
    qualifiedService: jsonb("qualified_service").$type<{
      list?: "eu" | "uk";
      territory: string;
      tspName: string;
      serviceName: string;
    }>(),
    validFrom: timestamp("valid_from").notNull(),
    validUntil: timestamp("valid_until").notNull(),
    encryptedP12: text("encrypted_p12").notNull(),
    encryptedPassword: text("encrypted_password").notNull(),
    passwordIv: text("password_iv").notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    revokedAt: timestamp("revoked_at"),
    revokedBy: text("revoked_by").references(() => user.id),
    revokedReason: text("revoked_reason"),
    kekId: text("kek_id"),
    custodyFormatVersion: integer("custody_format_version")
      .default(1)
      .notNull(),
  },
  (table) => [
    index("org_signing_cert_org_id_idx").on(table.organizationId),
    index("org_signing_cert_unit_id_idx").on(table.unitId),
    index("org_signing_cert_valid_until_idx").on(table.validUntil),
    index("org_signing_cert_is_default_idx").on(
      table.organizationId,
      table.unitId,
      table.isDefault,
    ),
  ],
);

export const organizationComplianceAuditLog = pgTable(
  "organization_compliance_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").notNull(),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "set null",
    }),
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    changes: jsonb("changes").$type<Record<string, unknown>>(),
    performedBy: text("performed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ipAddress: text("ip_address"),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
  },
  (table) => [
    index("organization_compliance_audit_org_idx").on(table.organizationId),
    index("organization_compliance_audit_action_idx").on(table.action),
    index("organization_compliance_audit_performed_at_idx").on(
      table.performedAt,
    ),
  ],
);

export const memberVisualSignature = pgTable(
  "member_visual_signature",
  {
    id: serial("id").primaryKey(),
    memberId: text("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    contentType: text("content_type").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    fileSize: integer("file_size").notNull(),
    uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("member_visual_sig_org_id_idx").on(table.organizationId),
    uniqueIndex("member_visual_sig_unique_idx").on(
      table.memberId,
      table.organizationId,
    ),
  ],
);
