import { sql } from "drizzle-orm";
import type { MethodStatus } from "@calibra-facil/schemas/machines";
import type {
  MethodCoverage,
  MethodMeasurementModel,
} from "@calibra-facil/schemas";
import type { UNCERTAINTY_DISTRIBUTIONS } from "@calibra-facil/shared";
import {
  pgTable,
  text,
  timestamp,
  boolean,
  index,
  uniqueIndex,
  serial,
  jsonb,
  integer,
} from "drizzle-orm/pg-core";
import type { MeasurementUnit } from "@calibra-facil/shared";
import { organization, user } from "./identity";
import { assetType } from "./assets";

export type MethodInputSource = "manual" | "asset_spec";

export type EccentricityIndicatorVariant = "circular_platform" | "road_scale";

export type EccentricityIndicatorConfig = {
  enabled?: boolean;
  variant?: EccentricityIndicatorVariant;
};

export type WeighingRangeResolverConfig = {
  enabled?: boolean;
  assetSpecKey?: string;
  pointColumn?: string;
  pointUnit?: MeasurementUnit;
  targetColumns?: {
    rangeLabel?: string;
    rangeMin?: string;
    rangeMax?: string;
    rangeUnit?: string;
    resolution?: string;
    resolutionUnit?: string;
  };
};

export type MethodTableColumnRole =
  | "standard_value"
  | "mass_standard_composition";

export type MassCompositionConfig = {
  targetUnit?: "mg" | "g" | "kg";
  optionSource?: "certified_values" | "composition_profiles";
  targetColumns?: {
    certifiedValue?: string;
    compositionLabel?: string;
    expandedUncertainty?: string;
    expandedUncertaintySquares?: string;
    maxError?: string;
    drift?: string;
    buoyancy?: string;
  };
  uncertaintyMode?: "expanded_rss" | "expanded_arithmetic";
  quantityMode?: "linear_per_item_then_rss" | "profile_linear";
};

export type MethodInputField = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "table";
  unit?: string;
  quantityKind?: string;
  required?: boolean;
  options?: string[];
  defaultValue?: string | number;
  source?: MethodInputSource;
  assetSpecKey?: string;
  allowOverride?: boolean;
  eccentricityIndicator?: EccentricityIndicatorConfig;
  weighingRangeResolver?: WeighingRangeResolverConfig;
  phaseBlockKey?: string;
  phaseBlockLabel?: string;
  columns?: Array<{
    key: string;
    label: string;
    type: "text" | "number";
    unit?: string;
    role?: MethodTableColumnRole;
    quantityKind?: string;
    phase?: "before" | "after" | "always";
    massComposition?: MassCompositionConfig;
  }>;
};

export type MethodFormulaReporting = {
  includeInCertificate?: boolean;
  role?:
    | "primary_result"
    | "expanded_uncertainty"
    | "coverage_factor"
    | "conformity_margin"
    | "conformity_verdict"
    | "uncertainty_component"
    | "auxiliary";
  group?: "calibration_result" | "uncertainty_budget" | "raw_calculation";
};

export type MethodFormula = {
  outputKey: string;
  expression: string;
  scope?: { kind: "scalar" } | { kind: "table_row"; tableKey: string };
  label?: string;
  unit?: string;
  reporting?: MethodFormulaReporting;
  metadata?: Record<string, unknown>;
};

export type MethodValidationOperator = "<" | "<=" | ">" | ">=" | "==" | "!=";

export type MethodValidation = {
  leftExpression: string;
  operator: MethodValidationOperator;
  rightExpression: string;
  message: string;
  severity: "error" | "warning";
  metadata?: Record<string, unknown>;
};

export type MethodVariableBinding =
  | {
      key: string;
      label?: string;
      source: "data_field";
      fieldKey: string;
    }
  | {
      key: string;
      label?: string;
      source: "table_statistic";
      fieldKey: string;
      columnKey: string;
      statistic: "mean" | "sample_stddev" | "count" | "min" | "max";
    }
  | {
      key: string;
      label?: string;
      source: "table_column";
      fieldKey: string;
      columnKey: string;
    }
  | {
      key: string;
      label?: string;
      source: "environment";
      field: "temperature" | "humidity" | "pressure";
    }
  | {
      key: string;
      label?: string;
      source: "standard";
      standardId?: number;
      valueKey: string;
    }
  | {
      key: string;
      label?: string;
      source: "standard_channel";
      standardId?: number;
      channelKey: string;
      property:
        | "value"
        | "correction"
        | "uncertainty"
        | "coverageFactor"
        | "drift";
    };

export type MethodTypeBComponent = {
  name: string;
  value: number;
  distribution: (typeof UNCERTAINTY_DISTRIBUTIONS)[number];
  coverageFactor?: number;
  divisor?: number;
  degreesOfFreedom?: number;
};

export type MethodCertificateContentSection =
  | {
      kind: "paragraphs";
      title: string;
      paragraphs: string[];
    }
  | {
      kind: "definition_list";
      title: string;
      items: Array<{ term: string; definition: string }>;
    }
  | {
      kind: "bullets";
      title?: string;
      items: string[];
    };

export type MethodCertificateContent = {
  procedureCode?: string;
  referenceStandards?: string[];
  certifiedValuesDisplay?: "full" | "hidden";
  massCompositionDisplay?: "full" | "hidden";
  uncertaintyBudgetDisplay?: "full" | "hidden";
  decisionRuleStatement?: string;
  decisionRuleKind?: "simple_acceptance" | "guarded_acceptance" | "non_binary";
  sections?: MethodCertificateContentSection[];
};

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
    accreditedScope: boolean("accredited_scope").default(false).notNull(),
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
