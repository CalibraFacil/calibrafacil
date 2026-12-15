import { sql } from "drizzle-orm";
import { calendarDate } from "../calendar-date";
import type {
  SpcStatus,
  PtOverallStatus,
  SignatoryAuthorizationStatus,
  TrainingStatus,
  CompetenceStatus,
  NonConformanceStatus,
  CorrectiveActionStatus,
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
  real,
  doublePrecision,
  foreignKey,
} from "drizzle-orm/pg-core";
import type {
  CmcExpressionType,
  MeasurementUnit,
  QuantityKind,
} from "@calibra-facil/shared";
import { organization, organizationUnit, user } from "./identity";
import { assetType } from "./assets";
import { referenceStandard } from "./standards";
import { calibrationJob } from "./jobs";
import { laboratoryAccreditation } from "./parties";

export const environmentalLimits = pgTable(
  "environmental_limits",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    assetTypeId: integer("asset_type_id").references(() => assetType.id, {
      onDelete: "cascade",
    }),
    temperatureMin: real("temperature_min"),
    temperatureMax: real("temperature_max"),
    humidityMin: real("humidity_min"),
    humidityMax: real("humidity_max"),
    pressureMin: real("pressure_min"),
    pressureMax: real("pressure_max"),
    updatedBy: text("updated_by").references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("env_limits_organization_id_idx").on(table.organizationId),
    index("env_limits_unit_id_idx").on(table.unitId),
    unique("env_limits_org_unit_asset_type_uidx")
      .on(table.organizationId, table.unitId, table.assetTypeId)
      .nullsNotDistinct(),
  ],
);

export const accreditedScopeLine = pgTable(
  "accredited_scope_line",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "cascade" }),
    quantityKind: text("quantity_kind").$type<QuantityKind>().notNull(),
    rangeMin: doublePrecision("range_min").notNull(),
    rangeMax: doublePrecision("range_max").notNull(),
    rangeUnit: text("range_unit").$type<MeasurementUnit>().notNull(),
    cmcType: text("cmc_type")
      .$type<CmcExpressionType>()
      .default("fixed")
      .notNull(),
    cmcA: doublePrecision("cmc_a").notNull(),
    cmcB: doublePrecision("cmc_b"),
    cmcUnit: text("cmc_unit").$type<MeasurementUnit>().notNull(),
    coverageFactor: doublePrecision("coverage_factor").default(2).notNull(),
    description: text("description"),
    assetTypeId: integer("asset_type_id").references(() => assetType.id),
    methodRootIds: integer("method_root_ids").array(),
    accreditationId: integer("accreditation_id").references(
      () => laboratoryAccreditation.id,
      { onDelete: "set null" },
    ),
    validFrom: calendarDate("valid_from"),
    validUntil: calendarDate("valid_until"),
    updatedBy: text("updated_by").references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
  },
  (table) => [
    index("accredited_scope_line_organization_id_idx").on(table.organizationId),
    index("accredited_scope_line_unit_id_idx").on(table.unitId),
    index("accredited_scope_line_accreditation_idx").on(table.accreditationId),
    foreignKey({
      columns: [table.accreditationId, table.organizationId],
      foreignColumns: [
        laboratoryAccreditation.id,
        laboratoryAccreditation.organizationId,
      ],
      name: "accredited_scope_line_accreditation_tenant_fk",
    }),
  ],
);

export const accreditedScopeLineAuditLog = pgTable(
  "accredited_scope_line_audit_log",
  {
    id: serial("id").primaryKey(),
    scopeLineId: integer("scope_line_id"),
    organizationId: text("organization_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by")
      .notNull()
      .references(() => user.id),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
  },
  (table) => [
    index("accredited_scope_line_audit_log_line_idx").on(table.scopeLineId),
    index("accredited_scope_line_audit_log_org_idx").on(table.organizationId),
  ],
);

export type CapaVerificationIndependence =
  | "independent"
  | "waived_single_verifier";

export type CorrectiveActionSource =
  | "internal_audit"
  | "customer_complaint"
  | "nc_detection"
  | "external_audit"
  | "management_review"
  | "proficiency_test"
  | "spc_signal";

export type CorrectiveActionType = "corrective" | "preventive";

export type CorrectiveActionSeverity = "minor" | "major" | "critical";

export type CorrectiveActionCategory =
  | "method"
  | "equipment"
  | "personnel"
  | "procedure"
  | "environment"
  | "other";

export type RootCauseAnalysisMethod =
  | "5_whys"
  | "fishbone"
  | "pareto"
  | "other";

export const correctiveAction = pgTable(
  "corrective_action",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    capaNumber: text("capa_number").notNull(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),

    source: text("source")
      .$type<CorrectiveActionSource>()
      .default("nc_detection")
      .notNull(),
    sourceReference: text("source_reference"),

    title: text("title").notNull().default(""),
    description: text("description").notNull().default(""),
    detectionDate: calendarDate("detection_date"),

    type: text("type")
      .$type<CorrectiveActionType>()
      .default("corrective")
      .notNull(),
    severity: text("severity")
      .$type<CorrectiveActionSeverity>()
      .default("minor")
      .notNull(),
    category: text("category")
      .$type<CorrectiveActionCategory>()
      .default("procedure")
      .notNull(),

    rootCauseAnalysis: text("root_cause_analysis"),
    rootCauseAnalysisMethod:
      text("rca_method").$type<RootCauseAnalysisMethod>(),

    actionPlan: text("action_plan"),
    preventiveMeasures: text("preventive_measures"),

    responsibleId: text("responsible_id").references(() => user.id),
    dueDate: calendarDate("due_date"),

    implementationEvidence: text("implementation_evidence"),
    implementedAt: timestamp("implemented_at"),

    investigationCompletedAt: timestamp("investigation_completed_at"),

    verifiedAt: timestamp("verified_at"),
    verifiedBy: text("verified_by").references(() => user.id),
    verificationNotes: text("verification_notes"),
    effectivenessConfirmed: boolean("effectiveness_confirmed"),
    verificationIndependence: text(
      "verification_independence",
    ).$type<CapaVerificationIndependence>(),
    verificationIndependenceJustification: text(
      "verification_independence_justification",
    ),

    status: text("status")
      .$type<CorrectiveActionStatus>()
      .default("OPEN")
      .notNull(),

    closedAt: timestamp("closed_at"),
    closedBy: text("closed_by").references(() => user.id),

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
    index("capa_organization_id_idx").on(table.organizationId),
    index("capa_status_idx").on(table.status),
    index("capa_responsible_id_idx").on(table.responsibleId),
    index("capa_severity_idx").on(table.severity),
    index("capa_category_idx").on(table.category),
    index("capa_source_idx").on(table.source),
    uniqueIndex("capa_org_number_uidx").on(
      table.organizationId,
      table.capaNumber,
    ),
  ],
);

export const correctiveActionAuditLog = pgTable(
  "corrective_action_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    capaId: integer("capa_id").notNull(),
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
    index("capa_audit_log_capa_id_idx").on(table.capaId),
    index("capa_audit_log_performed_at_idx").on(table.performedAt),
    index("corrective_action_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export type NonConformanceType =
  | "work"
  | "equipment"
  | "documentation"
  | "out_of_tolerance";

export type NonConformanceTriggerSource =
  | "manual"
  | "as_found_verdict"
  | "standard_recall";

export type NonConformanceDisposition =
  | "rework"
  | "scrap"
  | "use_as_is"
  | "concession";

export const nonConformance = pgTable(
  "non_conformance",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    ncNumber: text("nc_number").notNull(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    jobId: integer("job_id").references(() => calibrationJob.id),
    type: text("type").$type<NonConformanceType>().notNull(),
    triggerSource: text("trigger_source").$type<NonConformanceTriggerSource>(),
    description: text("description").notNull(),
    detectedBy: text("detected_by")
      .notNull()
      .references(() => user.id),
    detectedAt: timestamp("detected_at").notNull(),
    disposition: text("disposition").$type<NonConformanceDisposition>(),
    dispositionJustification: text("disposition_justification"),
    dispositionApprovedBy: text("disposition_approved_by").references(
      () => user.id,
    ),
    dispositionApprovedAt: timestamp("disposition_approved_at"),
    correctionTaken: text("correction_taken"),
    resolvedAt: timestamp("resolved_at"),
    resolvedBy: text("resolved_by").references(() => user.id),
    status: text("status")
      .$type<NonConformanceStatus>()
      .default("open")
      .notNull(),
    capaId: integer("capa_id").references(() => correctiveAction.id),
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
    index("nc_organization_id_idx").on(table.organizationId),
    index("nc_job_id_idx").on(table.jobId),
    index("nc_status_idx").on(table.status),
    index("nc_type_idx").on(table.type),
    index("nc_detected_at_idx").on(table.detectedAt),
    index("nc_capa_id_idx").on(table.capaId),
    uniqueIndex("nc_org_number_uidx").on(table.organizationId, table.ncNumber),
  ],
);

export const nonConformanceAuditLog = pgTable(
  "non_conformance_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    ncId: integer("nc_id").notNull(),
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
    index("nc_audit_log_nc_id_idx").on(table.ncId),
    index("nc_audit_log_performed_at_idx").on(table.performedAt),
    index("non_conformance_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export type TrainingType = "internal" | "external" | "ojt" | "proficiency_test";

export const personnelCompetence = pgTable(
  "personnel_competence",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    assetTypeId: integer("asset_type_id").references(() => assetType.id, {
      onDelete: "set null",
    }),
    scopeDescription: text("scope_description").notNull(),
    status: text("status")
      .$type<CompetenceStatus>()
      .default("REQUESTED")
      .notNull(),
    qualifiedAt: timestamp("qualified_at"),
    expiresAt: calendarDate("expires_at"),
    certificateR2Key: text("certificate_r2_key"),
    certificateFileName: text("certificate_file_name"),
    notes: text("notes"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => user.id),
    evaluatedBy: text("evaluated_by").references(() => user.id),
    approvedBy: text("approved_by").references(() => user.id),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("competence_organization_id_idx").on(table.organizationId),
    index("competence_user_id_idx").on(table.userId),
    index("competence_asset_type_id_idx").on(table.assetTypeId),
    index("competence_status_idx").on(table.status),
    index("competence_expires_at_idx").on(table.expiresAt),
    uniqueIndex("competence_org_user_asset_type_uidx")
      .on(table.organizationId, table.userId, table.assetTypeId)
      .where(sql`${table.userId} is not null`),
  ],
);

export const trainingRecord = pgTable(
  "training_record",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    competenceId: integer("competence_id").references(
      () => personnelCompetence.id,
      { onDelete: "set null" },
    ),
    title: text("title").notNull(),
    type: text("type").$type<TrainingType>().notNull(),
    status: text("status").$type<TrainingStatus>().default("planned").notNull(),
    provider: text("provider"),
    description: text("description"),
    startDate: calendarDate("start_date").notNull(),
    endDate: calendarDate("end_date"),
    hoursCompleted: integer("hours_completed"),
    certificateR2Key: text("certificate_r2_key"),
    certificateFileName: text("certificate_file_name"),
    score: real("score"),
    passingScore: real("passing_score"),
    passed: boolean("passed"),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("training_organization_id_idx").on(table.organizationId),
    index("training_user_id_idx").on(table.userId),
    index("training_competence_id_idx").on(table.competenceId),
    index("training_status_idx").on(table.status),
    index("training_start_date_idx").on(table.startDate),
  ],
);

export const personnelCompetenceAuditLog = pgTable(
  "personnel_competence_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    competenceId: integer("competence_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by").notNull(),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    reason: text("reason"),
  },
  (table) => [
    index("competence_audit_log_competence_id_idx").on(table.competenceId),
    index("competence_audit_log_performed_at_idx").on(table.performedAt),
    index("personnel_competence_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export const trainingRecordAuditLog = pgTable(
  "training_record_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    trainingRecordId: integer("training_record_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by").notNull(),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    reason: text("reason"),
  },
  (table) => [
    index("training_audit_log_training_id_idx").on(table.trainingRecordId),
    index("training_audit_log_performed_at_idx").on(table.performedAt),
    index("training_record_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export const authorizedSignatory = pgTable(
  "authorized_signatory",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    assetTypeId: integer("asset_type_id").references(() => assetType.id, {
      onDelete: "set null",
    }),
    scopeDescription: text("scope_description"),
    title: text("title"),
    status: text("status")
      .$type<SignatoryAuthorizationStatus>()
      .default("ACTIVE")
      .notNull(),
    authorizedBy: text("authorized_by")
      .notNull()
      .references(() => user.id),
    authorizedAt: timestamp("authorized_at").defaultNow().notNull(),
    expiresAt: calendarDate("expires_at"),
    revokedBy: text("revoked_by").references(() => user.id),
    revokedAt: timestamp("revoked_at"),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    deletedAt: timestamp("deleted_at"),
  },
  (table) => [
    index("authorized_signatory_organization_id_idx").on(table.organizationId),
    index("authorized_signatory_user_id_idx").on(table.userId),
    index("authorized_signatory_asset_type_id_idx").on(table.assetTypeId),
    index("authorized_signatory_status_idx").on(table.status),
    index("authorized_signatory_expires_at_idx").on(table.expiresAt),
    uniqueIndex("authorized_signatory_org_user_asset_type_uidx")
      .on(table.organizationId, table.userId, table.assetTypeId)
      .where(sql`${table.userId} is not null`),
  ],
);

export const authorizedSignatoryAuditLog = pgTable(
  "authorized_signatory_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    signatoryId: integer("signatory_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by").notNull(),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    reason: text("reason"),
  },
  (table) => [
    index("authorized_signatory_audit_log_signatory_id_idx").on(
      table.signatoryId,
    ),
    index("authorized_signatory_audit_log_performed_at_idx").on(
      table.performedAt,
    ),
    index("authorized_signatory_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export type PtActivityType = "proficiency_test" | "interlab_comparison";

export type PtScoreType = "en" | "z" | "z_prime" | "zeta";

export type PtScoreVerdict = "satisfactory" | "questionable" | "unsatisfactory";

export type PtResultPoint = {
  label: string;
  unit?: string | null;
  labValue: number;
  labUncertainty?: number | null;
  refValue: number;
  refUncertainty?: number | null;
  sigmaPt?: number | null;
  scoreType: PtScoreType;
  score?: number | null;
  verdict?: PtScoreVerdict | null;
};

export const proficiencyTest = pgTable(
  "proficiency_test",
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

    activityType: text("activity_type")
      .$type<PtActivityType>()
      .default("proficiency_test")
      .notNull(),

    provider: text("provider").notNull(),
    providerAccreditation: text("provider_accreditation"),

    ptRound: text("pt_round").notNull(),
    scopePart: text("scope_part").notNull(),
    metrologyKind: text("metrology_kind"),
    standardId: integer("standard_id").references(() => referenceStandard.id, {
      onDelete: "restrict",
    }),

    registrationDate: calendarDate("registration_date"),
    participationDate: calendarDate("participation_date"),
    resultReportedAt: timestamp("result_reported_at"),

    results: jsonb("results").$type<PtResultPoint[]>(),
    overallStatus: text("overall_status")
      .$type<PtOverallStatus>()
      .default("pending")
      .notNull(),

    capaId: integer("capa_id").references(() => correctiveAction.id),

    notes: text("notes"),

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
    index("proficiency_test_organization_id_idx").on(table.organizationId),
    index("proficiency_test_unit_id_idx").on(table.unitId),
    index("proficiency_test_status_idx").on(table.overallStatus),
    index("proficiency_test_scope_part_idx").on(table.scopePart),
    index("proficiency_test_standard_id_idx").on(table.standardId),
  ],
);

export const ptPlanItem = pgTable(
  "pt_plan_item",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "restrict",
    }),

    scopePart: text("scope_part").notNull(),
    riskJustification: text("risk_justification"),
    frequencyMonths: integer("frequency_months").default(48).notNull(),

    lastSatisfactoryAt: timestamp("last_satisfactory_at"),
    nextDueAt: calendarDate("next_due_at"),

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
    index("pt_plan_item_organization_id_idx").on(table.organizationId),
    index("pt_plan_item_next_due_at_idx").on(table.nextDueAt),
  ],
);

export const proficiencyTestAuditLog = pgTable(
  "proficiency_test_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    proficiencyTestId: integer("proficiency_test_id").notNull(),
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
    index("pt_audit_log_pt_id_idx").on(table.proficiencyTestId),
    index("pt_audit_log_performed_at_idx").on(table.performedAt),
    index("proficiency_test_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export const checkStandardReading = pgTable(
  "check_standard_reading",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id").references(() => organizationUnit.id, {
      onDelete: "restrict",
    }),
    standardId: integer("standard_id")
      .notNull()
      .references(() => referenceStandard.id, { onDelete: "restrict" }),

    parameter: text("parameter").notNull(),
    value: doublePrecision("value").notNull(),
    uncertainty: doublePrecision("uncertainty"),
    measuredAt: timestamp("measured_at").notNull(),
    sourceJobId: integer("source_job_id"),

    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("check_standard_reading_org_idx").on(table.organizationId),
    index("check_standard_reading_standard_idx").on(
      table.standardId,
      table.parameter,
      table.measuredAt,
    ),
  ],
);

export type SpcChartType = "i_mr" | "xbar_r" | "cusum" | "ewma";

export type SpcChartParams = {
  baselineWindow?: number | null;
  centerline?: number | null;
  sigma?: number | null;
  subgroupSize?: number | null;
  cusumK?: number | null;
  cusumH?: number | null;
  ewmaLambda?: number | null;
  ewmaK?: number | null;
  enabledRules?: string[] | null;
};

export type SpcRuleHit = {
  rule: string;
  severity: "trending" | "out_of_control";
  pointIndices: number[];
  description: string;
};

export type SpcEvaluationLimits = {
  centerline: number;
  sigma: number;
  ucl: number;
  lcl: number;
  secondaryUcl?: number | null;
  secondaryLcl?: number | null;
};

export type SpcEvaluation = {
  engineVersion: string;
  fingerprint: string;
  status: SpcStatus;
  sampleSize: number;
  limits?: SpcEvaluationLimits | null;
  ruleHits: SpcRuleHit[];
  evaluatedAt?: string | null;
};

export const controlChart = pgTable(
  "control_chart",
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
    standardId: integer("standard_id")
      .notNull()
      .references(() => referenceStandard.id, { onDelete: "restrict" }),
    parameter: text("parameter").notNull(),

    chartType: text("chart_type")
      .$type<SpcChartType>()
      .default("i_mr")
      .notNull(),
    params: jsonb("params").$type<SpcChartParams>(),

    status: text("status")
      .$type<SpcStatus>()
      .default("insufficient_data")
      .notNull(),
    lastEvaluation: jsonb("last_evaluation").$type<SpcEvaluation>(),
    lastEvaluatedAt: timestamp("last_evaluated_at"),

    ncId: integer("nc_id").references(() => nonConformance.id),
    capaId: integer("capa_id").references(() => correctiveAction.id),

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
    index("control_chart_organization_id_idx").on(table.organizationId),
    index("control_chart_status_idx").on(table.status),
    uniqueIndex("control_chart_standard_parameter_uidx").on(
      table.standardId,
      table.parameter,
    ),
  ],
);

export const controlChartAuditLog = pgTable(
  "control_chart_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    controlChartId: integer("control_chart_id").notNull(),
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
    index("control_chart_audit_log_chart_id_idx").on(table.controlChartId),
    index("control_chart_audit_log_performed_at_idx").on(table.performedAt),
    index("control_chart_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);
