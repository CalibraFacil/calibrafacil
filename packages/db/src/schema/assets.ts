import { sql } from "drizzle-orm";
import type { AssetStatus } from "@calibra-facil/schemas/machines";
import type { RegulatedIntervalKind } from "@calibra-facil/shared";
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
import type { MeasurementUnit } from "@calibra-facil/shared";
import { organization, organizationUnit, user } from "./identity";
import { customer } from "./customers";
import { instrumentModel } from "./instrument-catalog";

export type AssetTypeFieldDefinition = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "weighing_ranges";
  options?: string[];
  unit?: string;
  required?: boolean;
};

export const assetType = pgTable(
  "asset_type",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    slug: text("slug").notNull().unique(),
    description: text("description"),
    definition: jsonb("definition")
      .$type<AssetTypeFieldDefinition[]>()
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("asset_type_slug_uidx").on(table.slug)],
);

export type AssetIntervalSetBy = "customer_confirmed" | "engine_applied";

export type MetrologyRegime = "INDUSTRIAL" | "LEGAL" | "UNKNOWN";

export const asset = pgTable(
  "asset",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "cascade" }),
    labOrganizationId: text("lab_organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assetTypeId: integer("asset_type_id")
      .notNull()
      .references(() => assetType.id),
    specifications: jsonb("specifications").$type<Record<string, unknown>>(),
    name: text("name").notNull(),
    manufacturer: text("manufacturer"),
    model: text("model"),
    modelId: text("model_id").references(() => instrumentModel.id, {
      onDelete: "restrict",
    }),
    serialNumber: text("serial_number").notNull(),
    tag: text("tag").notNull(),
    status: text("status").$type<AssetStatus>().default("ACTIVE").notNull(),
    baseMeasurementUnit: text("base_measurement_unit").$type<MeasurementUnit>(),
    lastCalibrationDate: calendarDate("last_calibration_date"),
    nextCalibrationDate: calendarDate("next_calibration_date"),
    installedAt: calendarDate("installed_at"),
    comments: text("comments"),
    calibrationIntervalMonths: integer("calibration_interval_months"),
    intervalSetBy: text("interval_set_by").$type<AssetIntervalSetBy>(),
    intervalSetAt: timestamp("interval_set_at"),
    intervalSetByUserId: text("interval_set_by_user_id").references(
      () => user.id,
      { onDelete: "set null" },
    ),
    intervalRationale: text("interval_rationale"),
    metrologyRegime: text("metrology_regime")
      .$type<MetrologyRegime>()
      .default("INDUSTRIAL")
      .notNull(),
    regulatedInterval:
      jsonb("regulated_interval").$type<Record<string, unknown>>(),
    nextLegalVerificationDate: calendarDate("next_legal_verification_date"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("asset_unit_id_idx").on(table.unitId),
    index("asset_customer_id_idx").on(table.customerId),
    index("asset_type_id_idx").on(table.assetTypeId),
    index("asset_status_idx").on(table.status),
    index("asset_model_id_idx").on(table.modelId),
    uniqueIndex("asset_lab_org_tag_uidx").on(
      table.labOrganizationId,
      table.tag,
    ),
    index("asset_legal_verification_due_idx")
      .on(table.nextLegalVerificationDate)
      .where(sql`${table.metrologyRegime} = 'LEGAL'`),
    unique("asset_id_org_uidx").on(table.id, table.labOrganizationId),
  ],
);

export const assetAuditLog = pgTable(
  "asset_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    assetId: integer("asset_id").notNull(),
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
    index("asset_audit_log_asset_id_idx").on(table.assetId),
    index("asset_audit_log_performed_at_idx").on(table.performedAt),
    index("asset_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export type LegalMetrologyRegulationKind = RegulatedIntervalKind;

export type LegalMetrologyProvenance = "primary" | "secondary";

export const legalMetrologyRegulation = pgTable(
  "legal_metrology_regulation",
  {
    id: serial("id").primaryKey(),
    category: text("category").notNull(),
    kind: text("kind").$type<LegalMetrologyRegulationKind>().notNull(),
    valueMonths: integer("value_months"),
    byTechnology: jsonb("by_technology").$type<Record<string, number>>(),
    anchor: text("anchor"),
    operationalizedByDelegate: boolean("operationalized_by_delegate")
      .default(false)
      .notNull(),
    regulationReference: text("regulation_reference").notNull(),
    provenance: text("provenance").$type<LegalMetrologyProvenance>().notNull(),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex("legal_metrology_regulation_category_uidx").on(table.category),
  ],
);
