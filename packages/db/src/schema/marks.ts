import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  foreignKey,
  index,
  unique,
  serial,
  jsonb,
  integer,
  check,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import type {
  MarkAccountabilityStatus,
  MarkControlStubPlace,
  MarkEntryAction,
  MarkEntryOrigin,
  MarkEntrySource,
  MarkFoundCondition,
  MarkHandoverMethod,
  MarkNoticeKind,
  MarkNoticeStatus,
  MarkNumberMissingReason,
  MarkSealingPointSource,
  MarkStatus,
  MarkTracking,
  SupplyModel,
} from "@calibra-facil/shared/marks";
import { calendarDate } from "../calendar-date";
import { organization, organizationUnit, user } from "./identity";
import { asset } from "./assets";
import { instrumentModel } from "./instrument-catalog";
import { legalMetrologyAuthorization } from "./parties";
import { serviceOrder } from "./service-orders";
import { calibrationJob } from "./jobs";

export const markAttachment = pgTable(
  "mark_attachment",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    r2Key: text("r2_key").notNull(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("mark_attachment_org_idx").on(table.organizationId),
    unique("mark_attachment_id_org_uidx").on(table.id, table.organizationId),
  ],
);

export const assetModelSealingPoint = pgTable(
  "asset_model_sealing_point",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    modelKey: text("model_key").notNull(),
    modelId: text("model_id").references(() => instrumentModel.id, {
      onDelete: "restrict",
    }),
    code: text("code"),
    label: text("label").notNull(),
    position: integer("position").notNull(),
    source: text("source").$type<MarkSealingPointSource>().notNull(),
    confirmedBy: text("confirmed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    confirmedAt: timestamp("confirmed_at").defaultNow().notNull(),
  },
  (table) => [
    index("asset_model_sealing_point_org_idx").on(table.organizationId),
    unique("asset_model_sealing_point_model_position_uidx").on(
      table.organizationId,
      table.modelKey,
      table.position,
    ),
    unique("asset_model_sealing_point_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
  ],
);

export const markLot = pgTable(
  "mark_lot",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "restrict",
    }),
    authorizationId: integer("authorization_id")
      .notNull()
      .references(() => legalMetrologyAuthorization.id, {
        onDelete: "restrict",
      }),
    markType: text("mark_type").notNull(),
    tracking: text("tracking").$type<MarkTracking>().notNull(),
    numberScheme: text("number_scheme"),
    firstNumber: text("first_number"),
    lastNumber: text("last_number"),
    quantity: integer("quantity").notNull(),
    remaining: integer("remaining"),
    supplyModel: text("supply_model").$type<SupplyModel>().notNull(),
    authorityRequestRef: text("authority_request_ref"),
    authorityRequestDate: calendarDate("authority_request_date"),
    authorityRequestQuantity: integer("authority_request_quantity"),
    feeSlipNumber: text("fee_slip_number"),
    feeAmountCents: integer("fee_amount_cents"),
    feePaidOn: calendarDate("fee_paid_on"),
    feeProofAttachmentId: integer("fee_proof_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    handoverMethod: text("handover_method").$type<MarkHandoverMethod>(),
    handoverOn: calendarDate("handover_on"),
    handoverBy: text("handover_by"),
    handoverTrackingCode: text("handover_tracking_code"),
    handoverReceiptAttachmentId: integer(
      "handover_receipt_attachment_id",
    ).references(() => markAttachment.id, { onDelete: "restrict" }),
    supplierName: text("supplier_name"),
    supplierTaxId: text("supplier_tax_id"),
    invoiceNumber: text("invoice_number"),
    invoiceDate: calendarDate("invoice_date"),
    invoiceAttachmentId: integer("invoice_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    invoiceFiledWithAuthorityOn: calendarDate(
      "invoice_filed_with_authority_on",
    ),
    packLotCode: text("pack_lot_code"),
    conformityReportAttachmentId: integer(
      "conformity_report_attachment_id",
    ).references(() => markAttachment.id, { onDelete: "restrict" }),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    returnDueOn: calendarDate("return_due_on"),
    receivedOn: calendarDate("received_on").notNull(),
    receivedBy: text("received_by").references(() => user.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("mark_lot_org_idx").on(table.organizationId),
    index("mark_lot_authorization_idx").on(table.authorizationId),
    index("mark_lot_org_type_idx").on(table.organizationId, table.markType),
    unique("mark_lot_id_org_uidx").on(table.id, table.organizationId),
    foreignKey({
      columns: [table.authorizationId, table.organizationId],
      foreignColumns: [
        legalMetrologyAuthorization.id,
        legalMetrologyAuthorization.organizationId,
      ],
      name: "mark_lot_authorization_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.unitId, table.organizationId],
      foreignColumns: [organizationUnit.id, organizationUnit.organizationId],
      name: "mark_lot_unit_id_tenant_fk",
    }).onDelete("restrict"),
    check(
      "mark_lot_tracking_known",
      sql`${table.tracking} in ('serial', 'count')`,
    ),
    check(
      "mark_lot_supply_model_known",
      sql`${table.supplyModel} in ('authority_fee_slip', 'approved_supplier', 'accreditation_body', 'authority_free', 'own')`,
    ),
    check(
      "mark_lot_quantity_valid",
      sql`${table.quantity} > 0 and ${table.quantity} <= 5000 and (${table.remaining} is null or (${table.remaining} >= 0 and ${table.remaining} <= ${table.quantity}))`,
    ),
    check(
      "mark_lot_range_by_tracking",
      sql`(${table.tracking} = 'serial' and ${table.firstNumber} is not null and ${table.lastNumber} is not null and ${table.numberScheme} is not null and ${table.remaining} is null) or (${table.tracking} = 'count' and ${table.remaining} is not null)`,
    ),
  ],
);

export const markEntry = pgTable(
  "mark_entry",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    clientEntryId: text("client_entry_id").notNull(),
    assetId: integer("asset_id").references(() => asset.id, {
      onDelete: "restrict",
    }),
    serviceOrderId: integer("service_order_id").references(
      () => serviceOrder.id,
      { onDelete: "restrict" },
    ),
    calibrationJobId: integer("calibration_job_id").references(
      () => calibrationJob.id,
      { onDelete: "restrict" },
    ),
    action: text("action").$type<MarkEntryAction>().notNull(),
    origin: text("origin").$type<MarkEntryOrigin>().notNull(),
    markType: text("mark_type").notNull(),
    markId: integer("mark_id").references((): AnyPgColumn => mark.id, {
      onDelete: "restrict",
    }),
    lotId: integer("lot_id").references(() => markLot.id, {
      onDelete: "restrict",
    }),
    numberText: text("number_text"),
    numberMissingReason: text(
      "number_missing_reason",
    ).$type<MarkNumberMissingReason>(),
    sealingPointId: integer("sealing_point_id").references(
      () => assetModelSealingPoint.id,
      { onDelete: "set null" },
    ),
    sealingPointText: text("sealing_point_text"),
    foundCondition: text("found_condition").$type<MarkFoundCondition>(),
    irregularitySuspected: boolean("irregularity_suspected")
      .default(false)
      .notNull(),
    controlStubOn: text("control_stub_on").$type<MarkControlStubPlace>(),
    pendingSupply: boolean("pending_supply").default(false).notNull(),
    performedByUserId: text("performed_by_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    photoAttachmentId: integer("photo_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    source: text("source").$type<MarkEntrySource>().notNull(),
    revertedAt: timestamp("reverted_at"),
    revertedBy: text("reverted_by").references(() => user.id, {
      onDelete: "set null",
    }),
    revertReason: text("revert_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("mark_entry_org_idx").on(table.organizationId),
    index("mark_entry_service_order_idx").on(table.serviceOrderId),
    index("mark_entry_calibration_job_idx").on(table.calibrationJobId),
    index("mark_entry_asset_idx").on(table.assetId),
    index("mark_entry_mark_idx").on(table.markId),
    unique("mark_entry_org_client_entry_uidx").on(
      table.organizationId,
      table.clientEntryId,
    ),
    unique("mark_entry_id_org_uidx").on(table.id, table.organizationId),
    foreignKey({
      columns: [table.serviceOrderId, table.organizationId],
      foreignColumns: [serviceOrder.id, serviceOrder.organizationId],
      name: "mark_entry_service_order_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.calibrationJobId, table.organizationId],
      foreignColumns: [calibrationJob.id, calibrationJob.organizationId],
      name: "mark_entry_calibration_job_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.assetId, table.organizationId],
      foreignColumns: [asset.id, asset.labOrganizationId],
      name: "mark_entry_asset_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.lotId, table.organizationId],
      foreignColumns: [markLot.id, markLot.organizationId],
      name: "mark_entry_lot_id_tenant_fk",
    }).onDelete("restrict"),
    check(
      "mark_entry_one_job",
      sql`(${table.serviceOrderId} is null) <> (${table.calibrationJobId} is null)`,
    ),
    check(
      "mark_entry_action_known",
      sql`${table.action} in ('removed', 'applied')`,
    ),
    check(
      "mark_entry_origin_known",
      sql`${table.origin} in ('own_stock', 'own_unlisted', 'other')`,
    ),
    check(
      "mark_entry_source_known",
      sql`${table.source} in ('cloud', 'desktop', 'migration')`,
    ),
    check(
      "mark_entry_number_or_reason",
      sql`${table.numberText} is not null or ${table.numberMissingReason} is not null or ${table.pendingSupply} or ${table.source} = 'migration'`,
    ),
  ],
);

export const mark = pgTable(
  "mark",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    lotId: integer("lot_id")
      .notNull()
      .references(() => markLot.id, { onDelete: "restrict" }),
    markType: text("mark_type").notNull(),
    number: text("number").notNull(),
    displayNumber: text("display_number").notNull(),
    checkDigit: text("check_digit"),
    status: text("status").$type<MarkStatus>().default("available").notNull(),
    holderUserId: text("holder_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    heldSince: calendarDate("held_since"),
    appliedEntryId: integer("applied_entry_id").references(
      (): AnyPgColumn => markEntry.id,
      { onDelete: "set null" },
    ),
    removedEntryId: integer("removed_entry_id").references(
      (): AnyPgColumn => markEntry.id,
      { onDelete: "set null" },
    ),
    closedReason: text("closed_reason"),
    closedNote: text("closed_note"),
    closedOn: calendarDate("closed_on"),
    closedBy: text("closed_by").references(() => user.id, {
      onDelete: "set null",
    }),
    evidenceAttachmentId: integer("evidence_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    policeReportNumber: text("police_report_number"),
    sentToAuthorityOn: calendarDate("sent_to_authority_on"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("mark_org_idx").on(table.organizationId),
    index("mark_lot_idx").on(table.lotId),
    index("mark_holder_idx").on(table.holderUserId),
    index("mark_org_status_idx").on(table.organizationId, table.status),
    unique("mark_org_type_number_uidx").on(
      table.organizationId,
      table.markType,
      table.number,
    ),
    unique("mark_id_org_uidx").on(table.id, table.organizationId),
    foreignKey({
      columns: [table.lotId, table.organizationId],
      foreignColumns: [markLot.id, markLot.organizationId],
      name: "mark_lot_id_tenant_fk",
    }).onDelete("restrict"),
    check(
      "mark_holder_when_with_technician",
      sql`${table.status} <> 'with_technician' or ${table.holderUserId} is not null`,
    ),
  ],
);

export const markAccountability = pgTable(
  "mark_accountability",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    authorizationId: integer("authorization_id").references(
      () => legalMetrologyAuthorization.id,
      { onDelete: "restrict" },
    ),
    serviceOrderId: integer("service_order_id").references(
      () => serviceOrder.id,
      { onDelete: "restrict" },
    ),
    calibrationJobId: integer("calibration_job_id").references(
      () => calibrationJob.id,
      { onDelete: "restrict" },
    ),
    assetId: integer("asset_id").references(() => asset.id, {
      onDelete: "restrict",
    }),
    serviceDate: calendarDate("service_date").notNull(),
    dueOn: calendarDate("due_on"),
    status: text("status")
      .$type<MarkAccountabilityStatus>()
      .default("pending")
      .notNull(),
    servicePerformed: boolean("service_performed").default(true).notNull(),
    noSealRemovedDeclared: boolean("no_seal_removed_declared")
      .default(false)
      .notNull(),
    reportedAt: timestamp("reported_at"),
    reportedBy: text("reported_by").references(() => user.id, {
      onDelete: "set null",
    }),
    authorityRef: text("authority_ref"),
    evidenceAttachmentId: integer("evidence_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    unavailableNotedAt: timestamp("unavailable_noted_at"),
    unavailableNote: text("unavailable_note"),
    unavailableEvidenceAttachmentId: integer(
      "unavailable_evidence_attachment_id",
    ).references(() => markAttachment.id, { onDelete: "restrict" }),
    waiveReason: text("waive_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("mark_accountability_org_idx").on(table.organizationId),
    index("mark_accountability_org_status_due_idx").on(
      table.organizationId,
      table.status,
      table.dueOn,
    ),
    unique("mark_accountability_org_service_order_uidx").on(
      table.organizationId,
      table.serviceOrderId,
    ),
    unique("mark_accountability_org_calibration_job_uidx").on(
      table.organizationId,
      table.calibrationJobId,
    ),
    unique("mark_accountability_id_org_uidx").on(
      table.id,
      table.organizationId,
    ),
    foreignKey({
      columns: [table.serviceOrderId, table.organizationId],
      foreignColumns: [serviceOrder.id, serviceOrder.organizationId],
      name: "mark_accountability_service_order_id_tenant_fk",
    }).onDelete("restrict"),
    foreignKey({
      columns: [table.calibrationJobId, table.organizationId],
      foreignColumns: [calibrationJob.id, calibrationJob.organizationId],
      name: "mark_accountability_calibration_job_id_tenant_fk",
    }).onDelete("restrict"),
    check(
      "mark_accountability_one_job",
      sql`(${table.serviceOrderId} is null) <> (${table.calibrationJobId} is null)`,
    ),
  ],
);

export const markNotice = pgTable(
  "mark_notice",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    serviceOrderId: integer("service_order_id").references(
      () => serviceOrder.id,
      { onDelete: "restrict" },
    ),
    calibrationJobId: integer("calibration_job_id").references(
      () => calibrationJob.id,
      { onDelete: "restrict" },
    ),
    entryId: integer("entry_id")
      .notNull()
      .references(() => markEntry.id, { onDelete: "restrict" }),
    kind: text("kind").$type<MarkNoticeKind>().notNull(),
    status: text("status")
      .$type<MarkNoticeStatus>()
      .default("pending")
      .notNull(),
    channel: text("channel"),
    communicatedOn: calendarDate("communicated_on"),
    communicatedBy: text("communicated_by").references(() => user.id, {
      onDelete: "set null",
    }),
    proofAttachmentId: integer("proof_attachment_id").references(
      () => markAttachment.id,
      { onDelete: "restrict" },
    ),
    dismissReason: text("dismiss_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("mark_notice_org_status_idx").on(table.organizationId, table.status),
    unique("mark_notice_org_entry_kind_uidx").on(
      table.organizationId,
      table.entryId,
      table.kind,
    ),
    foreignKey({
      columns: [table.entryId, table.organizationId],
      foreignColumns: [markEntry.id, markEntry.organizationId],
      name: "mark_notice_entry_id_tenant_fk",
    }).onDelete("restrict"),
    check(
      "mark_notice_kind_known",
      sql`${table.kind} in ('seal_not_intact', 'irregularity', 'rejection_mark_present')`,
    ),
  ],
);

export const markEvent = pgTable(
  "mark_event",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    markId: integer("mark_id").references(() => mark.id, {
      onDelete: "restrict",
    }),
    lotId: integer("lot_id").references(() => markLot.id, {
      onDelete: "restrict",
    }),
    accountabilityId: integer("accountability_id").references(
      () => markAccountability.id,
      { onDelete: "restrict" },
    ),
    noticeId: integer("notice_id").references(() => markNotice.id, {
      onDelete: "restrict",
    }),
    command: text("command").notNull(),
    fromStatus: text("from_status"),
    toStatus: text("to_status"),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    serviceOrderId: integer("service_order_id"),
    calibrationJobId: integer("calibration_job_id"),
    note: text("note"),
    occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  },
  (table) => [
    index("mark_event_org_idx").on(table.organizationId),
    index("mark_event_mark_idx").on(table.markId),
    index("mark_event_lot_idx").on(table.lotId),
    index("mark_event_accountability_idx").on(table.accountabilityId),
  ],
);
