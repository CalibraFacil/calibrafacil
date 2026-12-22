import { sql } from "drizzle-orm";
import type {
  MethodMonteCarloRunStatus,
  MethodStatus,
} from "@calibra-facil/schemas/machines";
import type {
  MethodCertificateContent,
  MethodCoverage,
  MethodCurveFit,
  MethodPooledRepeatability,
  MethodFormula,
  MethodInputField,
  MethodMeasurementModel,
  MethodTypeBComponent,
  MethodValidation,
  MethodVariableBinding,
} from "@calibra-facil/schemas";
import {
  pgTable,
  text,
  timestamp,
  index,
  uniqueIndex,
  serial,
  jsonb,
  integer,
} from "drizzle-orm/pg-core";
import { organization, user } from "./identity";
import { assetType } from "./assets";

export const calibrationMethod = pgTable(
  "calibration_method",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    assetTypeId: integer("asset_type_id").references(() => assetType.id),
    name: text("name").notNull(),
    description: text("description"),
    version: integer("version").default(1).notNull(),
    status: text("status").$type<MethodStatus>().default("DRAFT").notNull(),
    dataFields: jsonb("data_fields").$type<MethodInputField[]>().notNull(),
    variableBindings: jsonb("variable_bindings")
      .$type<MethodVariableBinding[]>()
      .default([])
      .notNull(),
    formulas: jsonb("formulas").$type<MethodFormula[]>().default([]).notNull(),
    measurementModels: jsonb("measurement_models")
      .$type<MethodMeasurementModel[]>()
      .default([])
      .notNull(),
    coverage: jsonb("coverage").$type<MethodCoverage>(),
    pooledRepeatabilities: jsonb("pooled_repeatabilities")
      .$type<MethodPooledRepeatability[]>()
      .default([])
      .notNull(),
    curveFits: jsonb("curve_fits")
      .$type<MethodCurveFit[]>()
      .default([])
      .notNull(),
    validations: jsonb("validations")
      .$type<MethodValidation[]>()
      .default([])
      .notNull(),
    uncertaintyParams: jsonb("uncertainty_params")
      .$type<MethodTypeBComponent[]>()
      .default([])
      .notNull(),
    certificateContent: jsonb(
      "certificate_content",
    ).$type<MethodCertificateContent>(),
    compiledMethod: jsonb("compiled_method").$type<unknown>(),
    methodFingerprint: text("method_fingerprint"),
    methodEngine: jsonb("method_engine").$type<unknown>(),
    methodCompiledAt: timestamp("method_compiled_at"),
    publicationEvidence: jsonb("publication_evidence").$type<unknown>(),
    monteCarloValidation: jsonb("monte_carlo_validation").$type<unknown>(),
    parentId: integer("parent_id"),
    templateKey: text("template_key"),
    templateVersion: integer("template_version"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    technicalReviewedBy: text("technical_reviewed_by").references(
      () => user.id,
      {
        onDelete: "set null",
      },
    ),
    publishedAt: timestamp("published_at"),
    publishedBy: text("published_by").references(() => user.id, {
      onDelete: "set null",
    }),
    approvedBy: text("approved_by").references(() => user.id, {
      onDelete: "set null",
    }),
    archivedAt: timestamp("archived_at"),
  },
  (table) => [
    index("method_organization_id_idx").on(table.organizationId),
    index("method_asset_type_id_idx").on(table.assetTypeId),
    index("method_status_idx").on(table.status),
    index("method_parent_id_idx").on(table.parentId),
    uniqueIndex("method_org_name_version_uidx").on(
      table.organizationId,
      table.name,
      table.version,
    ),
  ],
);

export const methodAuditLog = pgTable(
  "method_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    methodId: integer("method_id").notNull(),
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
    index("method_audit_log_method_id_idx").on(table.methodId),
    index("method_audit_log_performed_at_idx").on(table.performedAt),
    index("method_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
  ],
);

export const methodMonteCarloRun = pgTable(
  "method_monte_carlo_run",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    methodId: integer("method_id")
      .notNull()
      .references(() => calibrationMethod.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<MethodMonteCarloRunStatus>()
      .notNull()
      .default("QUEUED"),
    contentFingerprint: text("content_fingerprint").notNull(),
    scenarios: jsonb("scenarios").$type<unknown>().notNull(),
    slots: integer("slots"),
    slotsDone: integer("slots_done").notNull().default(0),
    verdict: text("verdict"),
    failure: text("failure"),
    requestedBy: text("requested_by")
      .notNull()
      .references(() => user.id),
    requestedAt: timestamp("requested_at").defaultNow().notNull(),
    startedAt: timestamp("started_at"),
    deadlineAt: timestamp("deadline_at"),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [
    index("method_monte_carlo_run_org_idx").on(table.organizationId),
    index("method_monte_carlo_run_method_idx").on(
      table.methodId,
      table.requestedAt,
    ),
  ],
);
