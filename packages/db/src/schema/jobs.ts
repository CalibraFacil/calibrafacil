import type {
  CalibrationLocationSnapshot,
  CalibrationPhaseSnapshot,
} from "@calibra-facil/shared/calibration-record";
import { sql } from "drizzle-orm";
import type { CertificateRenderFailure } from "@calibra-facil/contracts/certificate-render-failure";
import type {
  MethodCurveFit,
  MethodMeasurementModel,
} from "@calibra-facil/schemas";
import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import type { SubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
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
  bigint,
  boolean,
  customType,
} from "drizzle-orm/pg-core";
import { calendarDate } from "../calendar-date";
import type {
  MeasurementUnit,
  ScopeComplianceFinding,
  ScopeComplianceStatus,
} from "@calibra-facil/shared";
import {
  type CertificateNumberingConfig,
  organization,
  organizationUnit,
  user,
} from "./identity";
import { customer } from "./customers";
import { asset } from "./assets";
import type {
  MethodCertificateContent,
  MethodFormula,
  MethodInputField,
  MethodTypeBComponent,
  MethodValidation,
  MethodVariableBinding,
} from "@calibra-facil/schemas";
import { service } from "./catalog";
import {
  type CertifiedValue,
  type ReferenceStandardKind,
  type ReferenceStandardMetrologyData,
  type UncertaintyDistribution,
} from "./standards";
import { calibrationVisit } from "./visits";
import { serviceOrder } from "./service-orders";

export type CertificateNumberingSnapshot = {
  profileId: number | null;
  profileName: string;
  config: CertificateNumberingConfig;
  sequenceKey: string;
  sequenceValue: number;
  generatedAt: string;
};

const bytea = customType<{ data: Uint8Array; driverData: Uint8Array }>({
  dataType() {
    return "bytea";
  },
});

export type IssuedCertificateRenderPipeline = "XLSX_LEGACY" | "FIXED_LAYOUT";

export type IssuedCertificateSnapshotStatus =
  | "ISSUED"
  | "SUPERSEDED"
  | "VOIDED";

export type IssuedCertificateStatusEventType =
  | "ISSUED"
  | "SUPERSEDED"
  | "WITHDRAWN"
  | "REINSTATED";

export type CertificateXlsxRenderPolicy = {
  formulas: "preserve" | "rejectVolatile";
  macros: "reject";
  externalLinks: "reject";
  converter: "gotenberg-libreoffice";
};

export type CertificateFixedLayoutRenderPolicy = {
  converter: "gotenberg-chromium";
  layoutKey: string;
  layoutVersion: string;
};

export type CertificateRenderPolicy =
  | CertificateXlsxRenderPolicy
  | CertificateFixedLayoutRenderPolicy;

export const issuedCertificateSnapshot = pgTable(
  "issued_certificate_snapshot",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    jobId: integer("job_id")
      .notNull()
      .references(() => calibrationJob.id, { onDelete: "restrict" }),
    templateId: integer("template_id"),
    templateVersionId: integer("template_version_id"),
    renderPipeline: text("render_pipeline")
      .$type<IssuedCertificateRenderPipeline>()
      .default("XLSX_LEGACY")
      .notNull(),
    certificateNumber: text("certificate_number"),
    pdfR2Key: text("pdf_r2_key").notNull(),
    pdfSha256: text("pdf_sha256").notNull(),
    layoutKey: text("layout_key"),
    layoutVersion: text("layout_version"),
    rendererVersion: text("renderer_version"),
    legacyXlsx: jsonb("legacy_xlsx").$type<Record<string, unknown>>(),
    renderPolicy: jsonb("render_policy").$type<CertificateRenderPolicy>(),
    renderMetadata: jsonb("render_metadata").$type<Record<string, unknown>>(),
    inputDataSnapshot: jsonb("input_data_snapshot")
      .$type<Record<string, unknown>>()
      .notNull(),
    status: text("status")
      .$type<IssuedCertificateSnapshotStatus>()
      .default("ISSUED")
      .notNull(),
    issuedBy: text("issued_by").references(() => user.id, {
      onDelete: "set null",
    }),
    issuedAt: timestamp("issued_at").defaultNow().notNull(),
    supersededById: integer("superseded_by_id"),
    voidedAt: timestamp("voided_at"),
    voidedBy: text("voided_by").references(() => user.id, {
      onDelete: "set null",
    }),
    voidReason: text("void_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("issued_certificate_snapshot_org_idx").on(table.organizationId),
    uniqueIndex("issued_certificate_snapshot_job_uidx").on(table.jobId),
    index("issued_certificate_snapshot_template_idx").on(table.templateId),
    index("issued_certificate_snapshot_version_idx").on(
      table.templateVersionId,
    ),
    index("issued_certificate_snapshot_status_idx").on(table.status),
  ],
);

export const issuedCertificateStatusEvent = pgTable(
  "issued_certificate_status_event",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    certificateId: integer("certificate_id")
      .notNull()
      .references(() => issuedCertificateSnapshot.id, { onDelete: "restrict" }),
    jobId: integer("job_id")
      .notNull()
      .references(() => calibrationJob.id, { onDelete: "restrict" }),
    event: text("event").$type<IssuedCertificateStatusEventType>().notNull(),
    supersededByJobId: integer("superseded_by_job_id").references(
      () => calibrationJob.id,
      { onDelete: "restrict" },
    ),
    reason: text("reason"),
    actorUserId: text("actor_user_id").references(() => user.id, {
      onDelete: "set null",
    }),
    source: text("source").$type<"api" | "worker" | "migration">().notNull(),
    occurredAt: timestamp("occurred_at").defaultNow().notNull(),
  },
  (table) => [
    index("issued_certificate_status_event_cert_idx").on(
      table.certificateId,
      table.id,
    ),
    index("issued_certificate_status_event_job_idx").on(table.jobId),
    index("issued_certificate_status_event_org_idx").on(table.organizationId),
    index("issued_certificate_status_event_event_occurred_idx").on(
      table.event,
      table.occurredAt,
    ),
    foreignKey({
      columns: [table.jobId, table.organizationId],
      foreignColumns: [calibrationJob.id, calibrationJob.organizationId],
      name: "issued_certificate_status_event_job_id_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export const certificateInput = pgTable(
  "certificate_input",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    jobId: integer("job_id")
      .notNull()
      .references(() => calibrationJob.id, { onDelete: "restrict" }),
    schemaVersion: integer("schema_version").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().notNull(),
    sha256: text("sha256").notNull(),
    layoutKey: text("layout_key").notNull(),
    layoutVersion: text("layout_version").notNull(),
    engineVersion: text("engine_version"),
    engineModuleSha256: text("engine_module_sha256"),
    engineModuleVerified: boolean("engine_module_verified"),
    language: text("language")
      .$type<CertificateLanguage>()
      .default("pt-BR")
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("certificate_input_job_uidx").on(table.jobId),
    index("certificate_input_org_idx").on(table.organizationId),
    foreignKey({
      columns: [table.jobId, table.organizationId],
      foreignColumns: [calibrationJob.id, calibrationJob.organizationId],
      name: "certificate_input_job_id_tenant_fk",
    }).onDelete("restrict"),
  ],
);

export type ReferenceStandardCertificateDocumentSnapshot = {
  documentId: number;
  r2Key: string;
  fileName: string;
  fileSize: number;
  sha256: string;
  uploadedAt: Date | string;
  certificateNumber: string;
  calibrationDate: Date | string;
  nextCalibrationDate: Date | string;
};

export type JobStatus =
  | "DRAFT"
  | "IN_PROGRESS"
  | "REVIEW"
  | "GENERATING_PDF"
  | "RENDER_FAILED"
  | "APPROVED"
  | "REJECTED"
  | "CANCELED"
  | "SUPERSEDED";

export type MethodSnapshot = {
  methodId: number;
  methodName: string;
  methodVersion: number;
  compiledMethod?: unknown;
  methodFingerprint?: string | null;
  engineVersion?: string | null;
  engineContractVersion?: string | null;
  engineModuleSha256?: string | null;
  normalizedMethodJson?: string | null;
  publicationEvidence?: unknown;
  dataFields: MethodInputField[];
  variableBindings: MethodVariableBinding[];
  formulas: MethodFormula[];
  measurementModels: MethodMeasurementModel[];
  curveFits?: MethodCurveFit[];
  validations: MethodValidation[];
  uncertaintyParams: MethodTypeBComponent[];
  certificateContent?: MethodCertificateContent | null;
};

export type AssetSnapshot = {
  assetId: number;
  assetTypeId: number;
  assetTypeName: string;
  assetTypeSlug: string;
  baseMeasurementUnit: MeasurementUnit | null;
  name: string;
  tag: string;
  serialNumber: string;
  manufacturer: string | null;
  model: string | null;
  specifications: Record<string, unknown> | null;
  capturedAt: string;
};

export type StandardSnapshot = {
  id: number;
  name: string;
  type?: string | null;
  kind?: ReferenceStandardKind;
  certificateNumber: string;
  calibratedBy?: string | null;
  calibrationProvider?: {
    accreditationNumber: string | null;
    mraRecognized: boolean;
  } | null;
  calibrationDate: Date;
  nextCalibrationDate: Date | null;
  uncertainty: number | null;
  uncertaintyUnit: string | null;
  coverageFactor: number;
  distribution: UncertaintyDistribution;
  drift: number | null;
  certifiedValues: CertifiedValue[] | null;
  metrologyData?: ReferenceStandardMetrologyData | null;
  certificateDocument?: ReferenceStandardCertificateDocumentSnapshot | null;
};

export type EnvironmentalLimitsSnapshot = {
  temperature?: { min: number; max: number };
  humidity?: { min: number; max: number };
  pressure?: { min: number; max: number };
};

export type EnvironmentalSnapshot = {
  temperature: string | null;
  humidity: string | null;
  pressure: string | null;
  recordedAt: string;
  recordedBy: string;
  limits: EnvironmentalLimitsSnapshot | null;
  withinLimits: boolean;
  outOfLimitsJustification: string | null;
};

export const calibrationJob = pgTable(
  "calibration_job",
  {
    id: serial("id").primaryKey(),
    publicId: text("public_id")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    jobId: text("job_id").notNull(),
    certificateName: text("certificate_name"),
    certificateNumberingSnapshot: jsonb(
      "certificate_numbering_snapshot",
    ).$type<CertificateNumberingSnapshot>(),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "restrict" }),
    unitId: integer("unit_id")
      .notNull()
      .references(() => organizationUnit.id, { onDelete: "restrict" }),
    customerId: integer("customer_id")
      .notNull()
      .references(() => customer.id, { onDelete: "restrict" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => asset.id, { onDelete: "restrict" }),
    serviceId: integer("service_id")
      .notNull()
      .references(() => service.id, { onDelete: "restrict" }),
    technicianId: text("technician_id").references(() => user.id, {
      onDelete: "set null",
    }),
    methodSnapshot: jsonb("method_snapshot").$type<MethodSnapshot>().notNull(),
    methodName: text("method_name").generatedAlwaysAs(
      sql`CASE WHEN jsonb_typeof("method_snapshot" -> 'methodName') = 'string' THEN "method_snapshot" ->> 'methodName' END`,
    ),
    methodVersion: integer("method_version").generatedAlwaysAs(
      sql`CASE WHEN jsonb_typeof("method_snapshot" -> 'methodVersion') = 'number' THEN ("method_snapshot" ->> 'methodVersion')::numeric::integer END`,
    ),
    assetSnapshot: jsonb("asset_snapshot").$type<AssetSnapshot>(),
    status: text("status").$type<JobStatus>().default("DRAFT").notNull(),
    visitId: integer("visit_id").references(() => calibrationVisit.id, {
      onDelete: "set null",
    }),
    sourceServiceOrderId: integer("source_service_order_id").references(
      () => serviceOrder.id,
      { onDelete: "set null" },
    ),
    dueDate: calendarDate("due_date"),
    performedAt: timestamp("performed_at"),
    data: jsonb("data").$type<Record<string, unknown>>(),
    results: jsonb("results").$type<Record<string, unknown>>(),
    asFoundConformity: text("as_found_conformity").$type<
      "CONFORMING" | "NON_CONFORMING" | "UNKNOWN"
    >(),
    asFoundMargins: jsonb("as_found_margins").$type<number[]>(),
    scopeComplianceStatus: text(
      "scope_compliance_status",
    ).$type<ScopeComplianceStatus>(),
    scopeComplianceFindings: jsonb("scope_compliance_findings").$type<
      ScopeComplianceFinding[]
    >(),
    scopeOverrideJustification: text("scope_override_justification"),
    methodDeviations: text("method_deviations"),
    standardsSnapshot: jsonb("standards_snapshot").$type<StandardSnapshot[]>(),
    environmentalSnapshot: jsonb(
      "environmental_snapshot",
    ).$type<EnvironmentalSnapshot>(),
    calibrationLocationSnapshot: jsonb(
      "calibration_location_snapshot",
    ).$type<CalibrationLocationSnapshot>(),
    calibrationPhaseSnapshot: jsonb(
      "calibration_phase_snapshot",
    ).$type<CalibrationPhaseSnapshot>(),
    certificateTemplateSnapshot: jsonb("certificate_template_snapshot").$type<
      Record<string, unknown>
    >(),
    certificateUrl: text("certificate_url"),
    labelUrl: text("label_url"),
    verificationToken: text("verification_token")
      .notNull()
      .unique()
      .default(sql`gen_random_uuid()`),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => user.id, { onDelete: "restrict" }),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => /* @__PURE__ */ new Date())
      .notNull(),
    submittedBy: text("submitted_by").references(() => user.id, {
      onDelete: "restrict",
    }),
    submittedAt: timestamp("submitted_at"),
    approvedBy: text("approved_by").references(() => user.id, {
      onDelete: "set null",
    }),
    approvedAt: timestamp("approved_at"),
    rejectedBy: text("rejected_by").references(() => user.id, {
      onDelete: "set null",
    }),
    rejectedAt: timestamp("rejected_at"),
    rejectionReason: text("rejection_reason"),
    renderFailure: jsonb("render_failure").$type<CertificateRenderFailure>(),
    supersedesId: integer("supersedes_id"),
    supersededById: integer("superseded_by_id"),
    amendmentNumber: integer("amendment_number"),
    amendmentReason: text("amendment_reason"),
    certificateLanguage: text(
      "certificate_language",
    ).$type<CertificateLanguage>(),
    supersededAt: timestamp("superseded_at"),
    signatureMetadata: jsonb("signature_metadata").$type<{
      signedAt: string;
      signerCertificateSerial: string;
      signerName: string;
      subjectIdentifier: SubjectIdentifier | null;
      pdfHash: string;
      ltvEnabled: boolean;
      timestamped?: boolean;
      timestampIcpBrasilConformant?: boolean;
    }>(),
    signatureVerdict: jsonb("signature_verdict").$type<{
      hashMatch: boolean | null;
      signatureCryptographicallyValid: boolean;
      chainValid: boolean;
      signerChainsToIcpRoot: boolean;
      certNotExpiredAtCheckDate: boolean;
      signaturePresent: boolean;
      timestampPresent?: boolean;
      timestamp?: { time: string | null; tsaCommonName: string | null } | null;
      revocationChecked?: boolean;
      certificateRevoked?: boolean | null;
      revocationTime?: string | null;
      signer: {
        commonName: string | null;
        identifier: SubjectIdentifier | null;
        certificateSerial: string | null;
      };
      trustList?: {
        list: "eu" | "uk";
        territory: string;
        tspName: string;
        serviceName: string;
      } | null;
      overall: "VALID" | "ALTERED" | "UNSIGNED" | "REVOKED" | "UNVERIFIABLE";
      details: string[];
      computedAt: string;
    }>(),
  },
  (table) => [
    index("job_unit_id_idx").on(table.unitId),
    index("job_organization_id_idx").on(table.organizationId),
    index("job_customer_id_idx").on(table.customerId),
    index("job_asset_id_idx").on(table.assetId),
    index("job_service_id_idx").on(table.serviceId),
    index("job_technician_id_idx").on(table.technicianId),
    index("job_status_idx").on(table.status),
    index("job_due_date_idx").on(table.dueDate),
    index("job_org_status_due_idx").on(
      table.organizationId,
      table.status,
      table.dueDate,
    ),
    index("job_org_status_approved_at_idx").on(
      table.organizationId,
      table.status,
      table.approvedAt,
    ),
    index("job_org_status_rejected_at_idx").on(
      table.organizationId,
      table.status,
      table.rejectedAt,
    ),
    index("job_org_created_at_idx").on(table.organizationId, table.createdAt),
    index("job_org_unit_created_idx").on(
      table.organizationId,
      table.unitId,
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("job_org_unit_status_created_idx").on(
      table.organizationId,
      table.unitId,
      table.status,
      table.createdAt.desc().nullsFirst(),
      table.id.desc().nullsFirst(),
    ),
    index("job_org_approved_at_idx").on(table.organizationId, table.approvedAt),
    index("job_open_org_due_idx")
      .on(table.organizationId, table.dueDate)
      .where(sql`${table.status} in ('DRAFT', 'IN_PROGRESS', 'REVIEW')`),
    uniqueIndex("job_org_job_id_uidx").on(table.organizationId, table.jobId),
    index("job_supersedes_id_idx").on(table.supersedesId),
    uniqueIndex("job_supersedes_id_uidx")
      .on(table.supersedesId)
      .where(
        sql`${table.supersedesId} is not null and ${table.status} <> 'CANCELED'`,
      ),
    index("job_superseded_by_id_idx").on(table.supersededById),
    index("job_source_service_order_id_idx").on(table.sourceServiceOrderId),
    unique("calibration_job_id_org_uidx").on(table.id, table.organizationId),
  ],
);

export const jobAuditLog = pgTable(
  "job_audit_log",
  {
    id: serial("id").primaryKey(),
    organizationId: text("organization_id").references(() => organization.id, {
      onDelete: "restrict",
    }),
    jobId: integer("job_id").notNull(),
    action: text("action").notNull(),
    changes: jsonb("changes"),
    performedBy: text("performed_by")
      .notNull()
      .references(() => user.id),
    performedAt: timestamp("performed_at").defaultNow().notNull(),
    ipAddress: text("ip_address"),
    reason: text("reason"),
    chainSeq: bigint("chain_seq", { mode: "number" }),
    prevHash: bytea("prev_hash"),
    rowHash: bytea("row_hash"),
  },
  (table) => [
    index("job_audit_log_job_id_idx").on(table.jobId),
    index("job_audit_log_performed_at_idx").on(table.performedAt),
    index("job_audit_log_action_idx").on(table.action),
    index("job_audit_log_org_performed_at_idx").on(
      table.organizationId,
      table.performedAt,
    ),
    uniqueIndex("job_audit_log_org_chain_seq_uidx").on(
      table.organizationId,
      table.chainSeq,
    ),
  ],
);
