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
import type { IntegrationStatus } from "@calibra-facil/shared";
import type { ClearanceSendOptions } from "@calibra-facil/shared/clearance";
import type {
  EInvoiceConnectionConfig,
  EInvoiceDeliveryChannel,
  EInvoiceDeliveryEnvironment,
  EInvoiceDeliveryErrorCode,
  EInvoiceDeliveryProvider,
  EInvoiceTransmissionStatus,
  LegalInvoiceStatus,
} from "@calibra-facil/shared/einvoice-delivery";
import { organization, organizationUnit, user } from "./identity";
import { billingDocument, paymentReceipt } from "./finance";
import { billingCreditNote } from "./credit-notes";
import { customer } from "./customers";

export const einvoiceConnection = pgTable(
  "einvoice_connection",
  {
    id: text("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    provider: text("provider").$type<EInvoiceDeliveryProvider>().notNull(),
    channel: text("channel").$type<EInvoiceDeliveryChannel>().notNull(),
    environment: text("environment")
      .$type<EInvoiceDeliveryEnvironment>()
      .default("production")
      .notNull(),
    status: text("status")
      .$type<IntegrationStatus>()
      .default("ACTIVE")
      .notNull(),
    config: jsonb("config").$type<EInvoiceConnectionConfig>().notNull(),
    encryptedSecret: text("encrypted_secret"),
    secretIv: text("secret_iv"),
    secretHint: text("secret_hint"),
    webhookTokenHash: text("webhook_token_hash"),
    remoteAccountId: text("remote_account_id"),
    authorizationExpiresAt: timestamp("authorization_expires_at"),
    accountName: text("account_name"),
    lastValidatedAt: timestamp("last_validated_at"),
    lastValidationError: text("last_validation_error"),
    lastPolledAt: timestamp("last_polled_at"),
    pollCursor: text("poll_cursor"),
    csdCertificate: text("csd_certificate"),
    csdCertificateNumber: text("csd_certificate_number"),
    csdValidFrom: timestamp("csd_valid_from"),
    csdValidUntil: timestamp("csd_valid_until"),
    csdEncryptedKey: text("csd_encrypted_key"),
    csdEncryptedPassword: text("csd_encrypted_password"),
    csdPasswordIv: text("csd_password_iv"),
    csdKekId: text("csd_kek_id"),
    csdCustodyFormatVersion: integer("csd_custody_format_version"),
    disabledAt: timestamp("disabled_at"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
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
    index("einvoice_connection_org_idx").on(table.organizationId),
    index("einvoice_connection_unit_idx").on(table.unitId),
    index("einvoice_connection_remote_account_idx").on(
      table.provider,
      table.remoteAccountId,
    ),
    unique("einvoice_connection_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    uniqueIndex("einvoice_connection_unit_channel_uidx").on(
      table.organizationId,
      table.unitId,
      table.channel,
    ),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "einvoice_connection_unit_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);

export const einvoiceTransmission = pgTable(
  "einvoice_transmission",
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
    connectionId: text("connection_id")
      .notNull()
      .references(() => einvoiceConnection.id, { onDelete: "restrict" }),
    provider: text("provider").$type<EInvoiceDeliveryProvider>().notNull(),
    channel: text("channel").$type<EInvoiceDeliveryChannel>().notNull(),
    environment: text("environment")
      .$type<EInvoiceDeliveryEnvironment>()
      .notNull(),
    billingDocumentId: integer("billing_document_id").references(
      () => billingDocument.id,
      { onDelete: "restrict" },
    ),
    creditNoteId: integer("credit_note_id").references(
      () => billingCreditNote.id,
      { onDelete: "restrict" },
    ),
    paymentReceiptId: integer("payment_receipt_id").references(
      () => paymentReceipt.id,
      { onDelete: "restrict" },
    ),
    documentNumber: text("document_number").notNull(),
    format: text("format").notNull(),
    processingRule: text("processing_rule"),
    recipientScheme: text("recipient_scheme"),
    recipientIdentifier: text("recipient_identifier"),
    status: text("status")
      .$type<EInvoiceTransmissionStatus>()
      .default("QUEUED")
      .notNull(),
    payload: text("payload").notNull(),
    payloadSha256: text("payload_sha256").notNull(),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    providerReference: text("provider_reference"),
    providerStatus: text("provider_status"),
    providerStatusCode: text("provider_status_code"),
    responseReason: text("response_reason"),
    providerTaxCents: integer("provider_tax_cents"),
    legalNumber: text("legal_number"),
    legalStatus: text("legal_status").$type<LegalInvoiceStatus>(),
    legalStatusCode: text("legal_status_code"),
    legalDetail: text("legal_detail"),
    legalStatusAt: timestamp("legal_status_at"),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at"),
    lastAttemptAt: timestamp("last_attempt_at"),
    nextPollAt: timestamp("next_poll_at"),
    lastErrorCode: text("last_error_code").$type<EInvoiceDeliveryErrorCode>(),
    lastErrorProviderCode: text("last_error_provider_code"),
    lastErrorMessage: text("last_error_message"),
    submittedAt: timestamp("submitted_at"),
    deliveredAt: timestamp("delivered_at"),
    respondedAt: timestamp("responded_at"),
    paidAt: timestamp("paid_at"),
    failedAt: timestamp("failed_at"),
    sendOptions: jsonb("send_options").$type<ClearanceSendOptions>(),
    clearanceNumber: text("clearance_number"),
    clearanceAt: timestamp("clearance_at"),
    clearanceReceipt: text("clearance_receipt"),
    verificationUrl: text("verification_url"),
    cancelReason: text("cancel_reason"),
    cancelReplacement: text("cancel_replacement"),
    cancelRequestedAt: timestamp("cancel_requested_at"),
    cancelledAt: timestamp("cancelled_at"),
    cancelReceipt: text("cancel_receipt"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("einvoice_transmission_org_idx").on(table.organizationId),
    index("einvoice_transmission_unit_idx").on(table.unitId),
    index("einvoice_transmission_connection_idx").on(table.connectionId),
    index("einvoice_transmission_document_idx").on(table.billingDocumentId),
    index("einvoice_transmission_credit_note_idx").on(table.creditNoteId),
    index("einvoice_transmission_payment_receipt_idx").on(
      table.paymentReceiptId,
    ),
    index("einvoice_transmission_clearance_number_idx").on(
      table.organizationId,
      table.clearanceNumber,
    ),
    index("einvoice_transmission_status_idx").on(
      table.status,
      table.nextAttemptAt,
    ),
    index("einvoice_transmission_legal_number_idx").on(
      table.organizationId,
      table.legalNumber,
    ),
    index("einvoice_transmission_provider_reference_idx").on(
      table.connectionId,
      table.providerReference,
    ),
    unique("einvoice_transmission_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.connectionId, table.organizationId],
      foreignColumns: [
        einvoiceConnection.id,
        einvoiceConnection.organizationId,
      ],
      name: "einvoice_transmission_connection_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "einvoice_transmission_unit_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.billingDocumentId, table.organizationId],
      foreignColumns: [billingDocument.id, billingDocument.organizationId],
      name: "einvoice_transmission_billing_document_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.creditNoteId, table.organizationId],
      foreignColumns: [billingCreditNote.id, billingCreditNote.organizationId],
      name: "einvoice_transmission_credit_note_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.paymentReceiptId, table.organizationId],
      foreignColumns: [paymentReceipt.id, paymentReceipt.organizationId],
      name: "einvoice_transmission_payment_receipt_id_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export const accountingContactLink = pgTable(
  "accounting_contact_link",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    connectionId: text("connection_id")
      .notNull()
      .references(() => einvoiceConnection.id, { onDelete: "cascade" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "cascade" }),
    remoteId: text("remote_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("accounting_contact_link_org_idx").on(table.organizationId),
    index("accounting_contact_link_customer_idx").on(table.customerId),
    unique("accounting_contact_link_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    uniqueIndex("accounting_contact_link_connection_customer_uidx").on(
      table.connectionId,
      table.customerId,
    ),
    foreignKey({
      columns: [table.connectionId, table.organizationId],
      foreignColumns: [
        einvoiceConnection.id,
        einvoiceConnection.organizationId,
      ],
      name: "accounting_contact_link_connection_id_tenant_fk",
    }).onDelete("cascade"),
    foreignKey({
      columns: [table.customerId, table.organizationId],
      foreignColumns: [customer.id, customer.labOrganizationId],
      name: "accounting_contact_link_customer_id_tenant_fk",
    }).onDelete("cascade"),
  ],
);
