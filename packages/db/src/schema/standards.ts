import { sql } from "drizzle-orm";
import type {
  MassProfileStatus,
  ReferenceStandardStatus,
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
  doublePrecision,
} from "drizzle-orm/pg-core";
import { calendarDate } from "../calendar-date";
import { organization, organizationUnit, user } from "./identity";

export type CertifiedValue = {
  nominal: string;
  authentication?: string | null;
  value: number;
  uncertainty: number;
  unit: string;
  maxError?: number | null;
  drift?: number | null;
  buoyancy?: number | null;
  coverageFactor?: number | null;
  compositionProfile?: boolean;
  profileKey?: string | null;
  profileClass?: string | null;
  profileQuantityAvailable?: number | null;
};

export type UncertaintyDistribution = "normal" | "rectangular";

export type ReferenceStandardKind =
  | "mass_single"
  | "mass_set"
  | "thermohygrometer"
  | "thermometer"
  | "hygrometer"
  | "barometer"
  | "manometer"
  | "dimensional"
  | "electrical"
  | "time_frequency"
  | "volume"
  | "force_torque"
  | "rpm"
  | "generic_scalar"
  | "generic_multi_channel";

export type ReferenceStandardMetrologyPoint = {
  reference?: number | null;
  indication?: number | null;
  meanReading?: number | null;
  correction?: number | null;
  uncertainty?: number | null;
  unit: string;
  coverageFactor?: number | null;
  degreesOfFreedom?: number | null;
  degreesOfFreedomOperator?: "exact" | "greater_than" | "infinity";
  repeatability?: number | null;
  metadata?: Record<string, unknown>;
};

export type ReferenceStandardMetrologyChannel = {
  key: string;
  label: string;
  quantity: string;
  value?: number | null;
  correction?: number | null;
  uncertainty?: number | null;
  unit: string;
  coverageFactor?: number | null;
  drift?: number | null;
  notes?: string | null;
  points?: ReferenceStandardMetrologyPoint[];
};

export type ReferenceStandardMassValue = {
  nominal: string;
  authentication?: string | null;
  value: number;
  uncertainty: number;
  unit: string;
  maxError?: number | null;
  drift?: number | null;
  buoyancy?: number | null;
  coverageFactor?: number | null;
};

export type ReferenceStandardCompositionProfile = {
  profileKey: string;
  profileClass?: string | null;
  nominal: string;
  value: number;
  uncertainty: number;
  unit: string;
  maxError?: number | null;
  drift?: number | null;
  buoyancy?: number | null;
  coverageFactor?: number | null;
  quantityAvailable?: number | null;
};

export type ReferenceStandardMetrologyData = {
  version: 1;
  channels: ReferenceStandardMetrologyChannel[];
  massValues: ReferenceStandardMassValue[];
  compositionProfiles: ReferenceStandardCompositionProfile[];
  notes?: string | null;
};

export const referenceStandard = pgTable(
  "reference_standard",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    name: text("name").notNull(),
    kind: text("kind")
      .$type<ReferenceStandardKind>()
      .default("generic_scalar")
      .notNull(),
    type: text("type"),
    serialNumber: text("serial_number").notNull(),
    manufacturer: text("manufacturer"),
    model: text("model"),
    certificateNumber: text("certificate_number").notNull(),
    calibratedBy: text("calibrated_by"),
    calibrationProviderAccreditationNumber: text(
      "calibration_provider_accreditation_number",
    ),
    calibrationProviderMraRecognized: boolean(
      "calibration_provider_mra_recognized",
    )
      .default(false)
      .notNull(),
    calibrationDate: calendarDate("calibration_date").notNull(),
    nextCalibrationDate: calendarDate("next_calibration_date").notNull(),
    referenceValue: doublePrecision("reference_value"),
    uncertainty: doublePrecision("uncertainty"),
    uncertaintyUnit: text("uncertainty_unit"),
    coverageFactor: doublePrecision("coverage_factor").default(2.0).notNull(),
    distribution: text("distribution")
      .$type<UncertaintyDistribution>()
      .default("normal")
      .notNull(),
    drift: doublePrecision("drift"),
    certifiedValues: jsonb("certified_values").$type<CertifiedValue[]>(),
    metrologyData:
      jsonb("metrology_data").$type<ReferenceStandardMetrologyData>(),
    status: text("status")
      .$type<ReferenceStandardStatus>()
      .default("ACTIVE")
      .notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("standard_unit_id_idx").on(table.unitId),
    index("standard_organization_id_idx").on(table.organizationId),
    index("standard_status_idx").on(table.status),
    index("standard_next_cal_date_idx").on(table.nextCalibrationDate),
    unique("reference_standard_id_org_uidx").on(table.id, table.organizationId),
  ],
);

export const massCompositionProfile = pgTable(
  "mass_composition_profile",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    profileKey: text("profile_key").notNull(),
    profileClass: text("profile_class").notNull(),
    nominalG: doublePrecision("nominal_g").notNull(),
    nominal: text("nominal").notNull(),
    value: doublePrecision("value").notNull(),
    uncertainty: doublePrecision("uncertainty").notNull(),
    unit: text("unit").default("g").notNull(),
    maxError: doublePrecision("max_error"),
    drift: doublePrecision("drift"),
    buoyancy: doublePrecision("buoyancy"),
    coverageFactor: doublePrecision("coverage_factor"),
    quantityAvailable: integer("quantity_available"),
    sourceStandardId: integer("source_standard_id").references(
      () => referenceStandard.id,
      { onDelete: "set null" },
    ),
    sourceCertificate: text("source_certificate"),
    status: text("status")
      .$type<MassProfileStatus>()
      .default("ACTIVE")
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("mass_composition_profile_org_idx").on(table.organizationId),
    index("mass_composition_profile_class_idx").on(
      table.organizationId,
      table.profileClass,
    ),
    uniqueIndex("mass_composition_profile_org_class_nominal_uidx").on(
      table.organizationId,
      table.profileClass,
      table.nominalG,
    ),
  ],
);

export type MassCompositionProfileRow =
  typeof massCompositionProfile.$inferSelect;

export const referenceStandardCertificateDocument = pgTable(
  "reference_standard_certificate_document",
  {
    id: serial("id").primaryKey(),
    standardId: integer("standard_id")
      .notNull()
      .references(() => referenceStandard.id, { onDelete: "restrict" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    certificateNumber: text("certificate_number").notNull(),
    calibrationDate: calendarDate("calibration_date").notNull(),
    nextCalibrationDate: calendarDate("next_calibration_date").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    fileSize: integer("file_size").notNull(),
    sha256: text("sha256").notNull(),
    r2Key: text("r2_key").notNull(),
    isCurrent: boolean("is_current").default(true).notNull(),
    uploadedBy: text("uploaded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    uploadedAt: timestamp("uploaded_at").defaultNow().notNull(),
  },
  (table) => [
    index("standard_certificate_document_standard_idx").on(table.standardId),
    index("standard_certificate_document_org_idx").on(table.organizationId),
    index("standard_certificate_document_unit_idx").on(table.unitId),
    index("standard_certificate_document_current_idx").on(
      table.standardId,
      table.isCurrent,
    ),
  ],
);

export const referenceStandardCalibration = pgTable(
  "reference_standard_calibration",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    standardId: integer("standard_id").notNull(),
    certificateNumber: text("certificate_number").notNull(),
    calibratedBy: text("calibrated_by"),
    calibrationProviderAccreditationNumber: text(
      "calibration_provider_accreditation_number",
    ),
    calibrationProviderMraRecognized: boolean(
      "calibration_provider_mra_recognized",
    )
      .default(false)
      .notNull(),
    calibrationDate: calendarDate("calibration_date").notNull(),
    nextCalibrationDate: calendarDate("next_calibration_date").notNull(),
    referenceValue: doublePrecision("reference_value"),
    uncertainty: doublePrecision("uncertainty"),
    uncertaintyUnit: text("uncertainty_unit"),
    coverageFactor: doublePrecision("coverage_factor"),
    certifiedValues: jsonb("certified_values").$type<CertifiedValue[]>(),
    metrologyData:
      jsonb("metrology_data").$type<ReferenceStandardMetrologyData>(),
    source: text("source").notNull(),
    recordedBy: text("recorded_by").references(() => user.id, {
      onDelete: "set null",
    }),
    recordedAt: timestamp("recorded_at").defaultNow().notNull(),
  },
  (table) => [
    index("reference_standard_calibration_standard_idx").on(
      table.organizationId,
      table.standardId,
      table.calibrationDate,
    ),
  ],
);

export const referenceStandardAuditLog = pgTable(
  "reference_standard_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    standardId: integer("standard_id").notNull(),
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
    index("standard_audit_log_standard_id_idx").on(table.standardId),
    index("standard_audit_log_performed_at_idx").on(table.performedAt),
    index("reference_standard_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);
