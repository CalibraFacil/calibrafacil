import { OOT_NOTIFICATION_STATUSES } from "@calibra-facil/schemas/machines";
import {
  FINANCIAL_STATUSES,
  ACCEPTANCE_CRITERION_SEVERITIES,
  CERTIFICATE_SECTION_DISPLAYS,
  ECCENTRICITY_INDICATOR_VARIANTS,
  ENVIRONMENT_FIELDS,
  FORMULA_REPORTING_GROUPS,
  FORMULA_REPORTING_ROLES,
  MEASUREMENT_MODEL_REPORTING_ROLES,
  REPORTING_PHASES,
  MASS_COMPOSITION_OPTION_SOURCES,
  MASS_COMPOSITION_QUANTITY_MODES,
  MASS_COMPOSITION_REFERENCE_BASES,
  MASS_COMPOSITION_UNCERTAINTY_MODES,
  MASS_UNITS,
  METHOD_COLUMN_PHASES,
  METHOD_INPUT_FIELD_SOURCES,
  METHOD_INPUT_FIELD_TYPES,
  METHOD_TABLE_COLUMN_ROLES,
  METHOD_TABLE_ROLES,
  METHOD_TABLE_COLUMN_TYPES,
  METHOD_VALIDATION_OPERATORS,
  METHOD_VALIDATION_SEVERITIES,
  STANDARD_CHANNEL_PROPERTIES,
  TABLE_STATISTICS,
  UNCERTAINTY_DISTRIBUTIONS,
} from "@calibra-facil/shared";
import { z } from "zod";
import {
  CalibrationLocationSnapshotSchema,
  CalibrationPhaseSnapshotSchema,
  CERTIFICATE_LIFECYCLE_STATUS,
  EnvironmentalSnapshotSchema,
  JobStatusSchema,
  MeasurementUnitSchema,
  NonConformanceStatusSchema,
  NonConformanceTypeSchema,
  ReferenceStandardKindSchema,
  UncertaintyDistributionSchema,
  AddressSchema,
  CertificateLanguageSchema,
} from "@calibra-facil/schemas";
import { scopeVerdictSchema } from "./common";
import { certificateRenderFailureSchema } from "./certificate-render-failure";

export type ServerShape<T> = T extends string
  ? string extends T
    ? string | Date
    : T
  : T extends readonly (infer Item)[]
    ? ServerShape<Item>[]
    : T extends object
      ? { [Key in keyof T]: ServerShape<T[Key]> }
      : T;

const isoTimestamp = z.string();
const nullableTimestamp = z.string().nullable();
const nullableString = z.string().nullable();
const nullableNumber = z.number().nullable();

const jobStatusSchema = JobStatusSchema;
export type JobStatus = z.infer<typeof jobStatusSchema>;

const financialStatusSchema = z.enum(FINANCIAL_STATUSES);

const jobFinancialContextShape = {
  documentId: nullableNumber.optional(),
  financialStatus: financialStatusSchema.optional(),
  invoiceDocumentNumber: nullableString.optional(),
  invoiceEligibility: z.boolean().optional(),
  overdueBalanceFlag: z.boolean().optional(),
};

const massUnitSchema = z.enum(MASS_UNITS);

const methodTableColumnSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(METHOD_TABLE_COLUMN_TYPES),
  unit: z.string().optional(),
  role: z.enum(METHOD_TABLE_COLUMN_ROLES).optional(),
  quantityKind: z.string().optional(),
  phase: z.enum(METHOD_COLUMN_PHASES).optional(),
  massComposition: z
    .object({
      targetUnit: massUnitSchema.optional(),
      optionSource: z.enum(MASS_COMPOSITION_OPTION_SOURCES).optional(),
      targetColumns: z
        .object({
          certifiedValue: z.string().optional(),
          compositionLabel: z.string().optional(),
          expandedUncertainty: z.string().optional(),
          standardUncertainty: z.string().optional(),
          maxError: z.string().optional(),
          drift: z.string().optional(),
          buoyancy: z.string().optional(),
        })
        .optional(),
      uncertaintyMode: z.enum(MASS_COMPOSITION_UNCERTAINTY_MODES).optional(),
      quantityMode: z.enum(MASS_COMPOSITION_QUANTITY_MODES).optional(),
      referenceBasis: z.enum(MASS_COMPOSITION_REFERENCE_BASES).optional(),
    })
    .optional(),
  standardValue: z
    .object({
      matchBy: z.literal("nominal").optional(),
      targetColumns: z
        .object({
          value: z.string().optional(),
          expandedUncertainty: z.string().optional(),
          coverageFactor: z.string().optional(),
          drift: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

const methodInputFieldSchema = z.object({
  key: z.string(),
  label: z.string(),
  type: z.enum(METHOD_INPUT_FIELD_TYPES),
  unit: z.string().optional(),
  quantityKind: z.string().optional(),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  defaultValue: z.union([z.string(), z.number()]).optional(),
  columns: z.array(methodTableColumnSchema).optional(),
  source: z.enum(METHOD_INPUT_FIELD_SOURCES).optional(),
  assetSpecKey: z.string().optional(),
  allowOverride: z.boolean().optional(),
  phaseBlockKey: z.string().optional(),
  phaseBlockLabel: z.string().optional(),
  tableRole: z.enum(METHOD_TABLE_ROLES).optional(),
  pointColumn: z.string().optional(),
  eccentricityIndicator: z
    .object({
      enabled: z.boolean().optional(),
      variant: z.enum(ECCENTRICITY_INDICATOR_VARIANTS).optional(),
    })
    .optional(),
  weighingRangeResolver: z
    .object({
      enabled: z.boolean().optional(),
      assetSpecKey: z.string().optional(),
      pointUnit: MeasurementUnitSchema.optional(),
      targetColumns: z
        .object({
          rangeLabel: z.string().optional(),
          rangeMin: z.string().optional(),
          rangeMax: z.string().optional(),
          rangeUnit: z.string().optional(),
          resolution: z.string().optional(),
          resolutionUnit: z.string().optional(),
        })
        .optional(),
    })
    .optional(),
});

const methodVariableBindingSchema = z.discriminatedUnion("source", [
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("data_field"),
    fieldKey: z.string(),
  }),
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("table_statistic"),
    fieldKey: z.string(),
    columnKey: z.string(),
    statistic: z.enum(TABLE_STATISTICS),
  }),
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("table_column"),
    fieldKey: z.string(),
    columnKey: z.string(),
  }),
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("environment"),
    field: z.enum(ENVIRONMENT_FIELDS),
  }),
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("standard"),
    standardId: z.number().optional(),
    valueKey: z.string(),
  }),
  z.object({
    key: z.string(),
    label: z.string().optional(),
    source: z.literal("standard_channel"),
    standardId: z.number().optional(),
    channelKey: z.string(),
    property: z.enum(STANDARD_CHANNEL_PROPERTIES),
  }),
]);

const formulaScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("scalar") }),
  z.object({ kind: z.literal("table_row"), tableKey: z.string() }),
]);

const formulaReportingSchema = z.object({
  includeInCertificate: z.boolean().optional(),
  role: z.enum(FORMULA_REPORTING_ROLES).optional(),
  group: z.enum(FORMULA_REPORTING_GROUPS).optional(),
  phase: z.enum(REPORTING_PHASES).optional(),
});

const measurementModelReportingSchema = z.object({
  includeInCertificate: z.boolean().optional(),
  role: z.enum(MEASUREMENT_MODEL_REPORTING_ROLES).optional(),
  phase: z.enum(REPORTING_PHASES).optional(),
});

const compiledMeasurementModelSnapshotSchema = z.object({
  key: z.string(),
  label: z.string().optional(),
  measurand: z.string().optional(),
  scope: formulaScopeSchema.optional(),
  outputUnit: z.string().optional(),
  reporting: measurementModelReportingSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const methodFormulaSchema = z.object({
  outputKey: z.string(),
  expression: z.string(),
  scope: formulaScopeSchema.optional(),
  label: z.string().optional(),
  unit: z.string().optional(),
  reporting: formulaReportingSchema.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const compiledMethodSnapshotSchema = z.object({
  methodFingerprint: z.string(),
  engine: z
    .object({
      engineVersion: z.string(),
      contractVersion: z.string(),
      moduleSha256: z.string(),
    })
    .optional(),
  formulas: z
    .array(
      z.object({
        key: z.string(),
        label: z.string().optional(),
        expression: z.string(),
        scope: formulaScopeSchema.optional(),
        normalForm: z.string().optional(),
        formulaFingerprint: z.string().optional(),
        variables: z.array(z.string()).optional(),
        outputUnit: z.string().optional(),
        reporting: formulaReportingSchema.optional(),
        metadata: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .optional(),
  acceptanceCriteria: z
    .array(
      z.object({
        key: z.string(),
        label: z.string().optional(),
        expression: z.string(),
        severity: z.enum(ACCEPTANCE_CRITERION_SEVERITIES),
        message: z.string(),
        normalForm: z.string().optional(),
        criterionFingerprint: z.string().optional(),
        metadata: z.record(z.string(), z.unknown()).optional(),
      }),
    )
    .optional(),
  measurementModels: z.array(compiledMeasurementModelSnapshotSchema).optional(),
});
export type CompiledMethodSnapshot = z.infer<
  typeof compiledMethodSnapshotSchema
>;

const methodValidationSchema = z.object({
  leftExpression: z.string(),
  operator: z.enum(METHOD_VALIDATION_OPERATORS),
  rightExpression: z.string(),
  message: z.string(),
  severity: z.enum(METHOD_VALIDATION_SEVERITIES),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const methodTypeBComponentSchema = z.object({
  name: z.string(),
  value: z.number(),
  distribution: z.enum(UNCERTAINTY_DISTRIBUTIONS),
  coverageFactor: z.number().optional(),
  divisor: z.number().optional(),
  degreesOfFreedom: z.number().optional(),
});

const methodCertificateContentSchema = z.object({
  procedureCode: z.string().optional(),
  referenceStandards: z.array(z.string()).optional(),
  certifiedValuesDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  massCompositionDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  uncertaintyBudgetDisplay: z.enum(CERTIFICATE_SECTION_DISPLAYS).optional(),
  decisionRule: z.unknown().optional(),
  sections: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({
          kind: z.literal("paragraphs"),
          title: z.string(),
          paragraphs: z.array(z.string()),
        }),
        z.object({
          kind: z.literal("definition_list"),
          title: z.string(),
          items: z.array(
            z.object({ term: z.string(), definition: z.string() }),
          ),
        }),
        z.object({
          kind: z.literal("bullets"),
          title: z.string().optional(),
          items: z.array(z.string()),
        }),
      ]),
    )
    .optional(),
});

export const jobMethodSnapshotSchema = z.object({
  methodId: z.number(),
  methodName: z.string(),
  methodVersion: z.number(),
  compiledMethod: z.unknown().optional(),
  methodFingerprint: nullableString.optional(),
  engineVersion: nullableString.optional(),
  engineContractVersion: nullableString.optional(),
  engineModuleSha256: nullableString.optional(),
  normalizedMethodJson: nullableString.optional(),
  publicationEvidence: z.unknown().optional(),
  dataFields: z.array(methodInputFieldSchema),
  variableBindings: z.array(methodVariableBindingSchema),
  formulas: z.array(methodFormulaSchema),
  measurementModels: z.array(z.unknown()),
  validations: z.array(methodValidationSchema),
  uncertaintyParams: z.array(methodTypeBComponentSchema),
  certificateContent: methodCertificateContentSchema.nullable().optional(),
});

export const certifiedValueSchema = z.object({
  nominal: z.string(),
  authentication: nullableString.optional(),
  value: z.number(),
  uncertainty: z.number(),
  unit: z.string(),
  maxError: nullableNumber.optional(),
  drift: nullableNumber.optional(),
  buoyancy: nullableNumber.optional(),
  coverageFactor: nullableNumber.optional(),
  compositionProfile: z.boolean().optional(),
  profileKey: nullableString.optional(),
  profileClass: nullableString.optional(),
  profileQuantityAvailable: nullableNumber.optional(),
});

const metrologyPointSchema = z.object({
  reference: nullableNumber.optional(),
  indication: nullableNumber.optional(),
  meanReading: nullableNumber.optional(),
  correction: nullableNumber.optional(),
  uncertainty: nullableNumber.optional(),
  unit: z.string(),
  coverageFactor: nullableNumber.optional(),
  degreesOfFreedom: nullableNumber.optional(),
  degreesOfFreedomOperator: z
    .enum(["exact", "greater_than", "infinity"])
    .optional(),
  repeatability: nullableNumber.optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const metrologyDataSchema = z.object({
  version: z.literal(1),
  channels: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      quantity: z.string(),
      value: nullableNumber.optional(),
      correction: nullableNumber.optional(),
      uncertainty: nullableNumber.optional(),
      unit: z.string(),
      coverageFactor: nullableNumber.optional(),
      drift: nullableNumber.optional(),
      notes: nullableString.optional(),
      points: z.array(metrologyPointSchema).optional(),
    }),
  ),
  massValues: z.array(
    z.object({
      nominal: z.string(),
      authentication: nullableString.optional(),
      value: z.number(),
      uncertainty: z.number(),
      unit: z.string(),
      maxError: nullableNumber.optional(),
      drift: nullableNumber.optional(),
      buoyancy: nullableNumber.optional(),
      coverageFactor: nullableNumber.optional(),
    }),
  ),
  compositionProfiles: z.array(z.unknown()),
  notes: nullableString.optional(),
});

const jobStandardSnapshotSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: nullableString.optional(),
  kind: ReferenceStandardKindSchema.optional(),
  certificateNumber: z.string(),
  calibratedBy: nullableString.optional(),
  calibrationProvider: z
    .object({
      accreditationNumber: nullableString,
      mraRecognized: z.boolean(),
    })
    .nullable()
    .optional(),
  calibrationDate: isoTimestamp,
  nextCalibrationDate: nullableTimestamp,
  uncertainty: nullableNumber,
  uncertaintyUnit: nullableString,
  coverageFactor: z.number(),
  distribution: UncertaintyDistributionSchema,
  drift: nullableNumber,
  certifiedValues: z.array(certifiedValueSchema).nullable(),
  metrologyData: metrologyDataSchema.nullable().optional(),
  certificateDocument: z
    .object({
      documentId: z.number(),
      r2Key: z.string(),
      fileName: z.string(),
      fileSize: z.number(),
      sha256: z.string(),
      uploadedAt: isoTimestamp,
      certificateNumber: z.string(),
      calibrationDate: isoTimestamp,
      nextCalibrationDate: isoTimestamp,
    })
    .nullable()
    .optional(),
});

const jobEnvironmentalSnapshotSchema = EnvironmentalSnapshotSchema;
const jobCalibrationLocationSnapshotSchema = CalibrationLocationSnapshotSchema;
const jobCalibrationPhaseSnapshotSchema = CalibrationPhaseSnapshotSchema;

const jobAssetSnapshotSchema = z.object({
  assetId: z.number(),
  assetTypeId: z.number(),
  assetTypeName: z.string(),
  assetTypeSlug: z.string(),
  baseMeasurementUnit: MeasurementUnitSchema.nullable(),
  name: z.string(),
  tag: z.string(),
  serialNumber: z.string(),
  manufacturer: nullableString,
  model: nullableString,
  specifications: z.record(z.string(), z.unknown()).nullable(),
  capturedAt: isoTimestamp,
});

const scopeComplianceStatusSchema = z.enum([
  "PASS",
  "OUT_OF_SCOPE",
  "U_BELOW_CMC",
  "PARTIALLY_EVALUATED",
  "NOT_EVALUATED",
  "NO_SCOPE_LINES",
  "METHOD_NOT_VALIDATED",
]);

const jobAccreditationSealSchema = z.object({
  accredited: z.boolean(),
  withheldReason: nullableString,
  evaluatedAt: z.string(),
  bodyCode: z.string().optional(),
  verdict: scopeVerdictSchema.optional(),
  outsidePointsMarked: z.boolean().optional(),
});

const jobCertificateLanguageSchema = z.object({
  language: CertificateLanguageSchema,
  source: z.enum(["frozen", "job", "customer", "laboratory"]),
});
export type JobCertificateLanguage = z.infer<
  typeof jobCertificateLanguageSchema
>;

const scopeComplianceFindingSchema = z.object({
  kind: z.enum(["out_of_scope", "u_below_cmc", "not_evaluated"]),
  reason: z
    .enum(["no_uncertainty", "incompatible_unit", "coverage_probability"])
    .nullable()
    .optional(),
  pointValue: z.number(),
  pointUnit: z.string(),
  reportedU: nullableString,
  cmcValue: nullableString,
  cmcUnit: nullableString,
  coveragePercent: nullableString.optional(),
  scopeLineId: nullableNumber,
  message: z.string(),
  tableKey: nullableString.optional(),
  rowIndex: nullableNumber.optional(),
});

export const jobScopeAssessmentSchema = z.object({
  verdict: scopeVerdictSchema,
  status: scopeComplianceStatusSchema.nullable(),
  findings: z.array(scopeComplianceFindingSchema),
  pointsTotal: z.number(),
  pointsEvaluated: z.number(),
});
export type JobScopeAssessment = z.infer<typeof jobScopeAssessmentSchema>;

const asFoundConformitySchema = z.enum([
  "CONFORMING",
  "NON_CONFORMING",
  "UNKNOWN",
]);

const jsonRecordSchema = z.record(z.string(), z.unknown());

const jobListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  jobId: z.string(),
  certificateName: nullableString,
  status: jobStatusSchema,
  dueDate: nullableTimestamp,
  performedAt: nullableTimestamp,
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
  approvedAt: nullableTimestamp,
  customerId: z.number(),
  customerPublicId: z.string(),
  customerName: nullableString,
  assetId: z.number(),
  assetPublicId: z.string(),
  assetName: nullableString,
  assetTag: nullableString,
  serviceId: z.number(),
  serviceName: nullableString,
  technicianId: nullableString,
  technicianName: nullableString,
  methodName: z.string().optional(),
  methodVersion: z.number().optional(),
  isOverdue: z.boolean().nullable(),
  daysUntilDue: nullableNumber,
  ...jobFinancialContextShape,
  syncState: nullableString.optional(),
});
export type JobListItem = z.infer<typeof jobListItemSchema>;

export const jobsListResponseSchema = z.object({
  data: z.array(jobListItemSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    totalPages: z.number(),
  }),
});
export type JobsListResponse = z.infer<typeof jobsListResponseSchema>;

const JOB_ACTIONS = [
  "approve",
  "reject",
  "cancel",
  "assign",
  "amend",
  "withdraw",
  "retry_render",
] as const;
export type JobAction = (typeof JOB_ACTIONS)[number];

const jobActionVerdictSchema = z.union([
  z.object({ allowed: z.literal(true) }),
  z.object({
    allowed: z.literal(false),
    reason: z.enum([
      "status",
      "permission",
      "self_approval",
      "certificate_withdrawn",
      "amendment_in_progress",
    ]),
  }),
]);
export type JobActionVerdict = z.infer<typeof jobActionVerdictSchema>;

const jobAllowedActionsSchema = z.object({
  approve: jobActionVerdictSchema,
  reject: jobActionVerdictSchema,
  cancel: jobActionVerdictSchema,
  assign: jobActionVerdictSchema,
  amend: jobActionVerdictSchema,
  withdraw: jobActionVerdictSchema,
  retry_render: jobActionVerdictSchema,
});
export type JobAllowedActions = z.infer<typeof jobAllowedActionsSchema>;

const certificateLifecycleStatusSchema = z.enum(
  CERTIFICATE_LIFECYCLE_STATUS.states,
);

const jobCertificateLifecycleSchema = z.object({
  status: certificateLifecycleStatusSchema,
  changedAt: nullableTimestamp,
  reason: nullableString,
});

const jobAmendmentInProgressSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  jobId: z.string(),
  status: jobStatusSchema,
});

export const jobDetailSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  methodPublicId: nullableString.optional(),
  standardPublicIds: z.record(z.string(), z.string()).optional(),
  jobId: z.string(),
  certificateName: nullableString,
  certificateNumberingSnapshot: jsonRecordSchema.nullable(),
  organizationId: z.string(),
  status: jobStatusSchema,
  dueDate: nullableTimestamp,
  performedAt: nullableTimestamp,
  data: jsonRecordSchema.nullable(),
  results: jsonRecordSchema.nullable(),
  standardsSnapshot: z.array(jobStandardSnapshotSchema).nullable(),
  environmentalSnapshot: jobEnvironmentalSnapshotSchema.nullable(),
  calibrationLocationSnapshot: jobCalibrationLocationSnapshotSchema.nullable(),
  calibrationPhaseSnapshot: jobCalibrationPhaseSnapshotSchema.nullable(),
  scopeComplianceStatus: scopeComplianceStatusSchema.nullable(),
  scopeComplianceFindings: z.array(scopeComplianceFindingSchema).nullable(),
  scopeOverrideJustification: nullableString,
  accreditationSeal: jobAccreditationSealSchema.nullable().optional(),
  scopeAssessment: jobScopeAssessmentSchema.nullable().optional(),
  unexaminedFirstOrderDoubts: z
    .array(
      z.enum([
        "DIAG_SECOND_ORDER_SIGNIFICANT",
        "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
        "DIAG_ZERO_COMBINED_UNCERTAINTY",
      ]),
    )
    .optional(),
  certificateLanguage: jobCertificateLanguageSchema.optional(),
  certificateLifecycle: jobCertificateLifecycleSchema.nullable().optional(),
  amendmentInProgress: jobAmendmentInProgressSchema.nullable().optional(),
  allowedActions: jobAllowedActionsSchema.optional(),
  methodDeviations: nullableString,
  assetSnapshot: jobAssetSnapshotSchema.nullable(),
  certificateUrl: nullableString,
  certificateSigned: z.boolean().optional(),
  labelUrl: nullableString,
  methodSnapshot: jobMethodSnapshotSchema,
  createdAt: isoTimestamp,
  createdBy: z.string(),
  updatedAt: isoTimestamp,
  approvedBy: nullableString,
  approvedAt: nullableTimestamp,
  rejectedBy: nullableString,
  rejectedAt: nullableTimestamp,
  rejectionReason: nullableString,
  renderFailure: certificateRenderFailureSchema.nullable(),
  supersedesId: nullableNumber,
  supersedesPublicId: nullableString,
  supersededById: nullableNumber,
  supersededByPublicId: nullableString,
  amendmentNumber: nullableNumber,
  amendmentReason: nullableString,
  supersededAt: nullableTimestamp,
  customerId: z.number(),
  customerPublicId: z.string(),
  customerName: nullableString,
  customerTaxId: nullableString,
  customerAddress: AddressSchema.nullable(),
  labName: nullableString,
  labStreet: nullableString,
  labNumber: nullableString,
  labComplement: nullableString,
  labLocality: nullableString,
  labCity: nullableString,
  labSubdivision: nullableString,
  labPostalCode: nullableString,
  assetId: z.number(),
  assetPublicId: z.string(),
  assetName: nullableString,
  assetTag: nullableString,
  assetTypeId: nullableNumber,
  assetSerialNumber: nullableString,
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetBaseMeasurementUnit: MeasurementUnitSchema.nullable(),
  assetSpecifications: jsonRecordSchema.nullable(),
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
  assetTypeDefinition: z.array(jsonRecordSchema).nullable(),
  serviceId: z.number(),
  serviceName: nullableString,
  servicePrice: nullableNumber,
  serviceTat: nullableNumber,
  technicianId: nullableString,
  technicianName: nullableString,
  approverName: nullableString,
  rejectorName: nullableString,
  isOverdue: z.boolean().nullable(),
  daysUntilDue: nullableNumber,
  ...jobFinancialContextShape,
  unitId: z.number(),
  asFoundConformity: asFoundConformitySchema.nullable(),
  asFoundMargins: z.array(z.number()).nullable(),
});
export type JobDetail = z.infer<typeof jobDetailSchema>;

export const jobRowSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  jobId: z.string(),
  certificateName: nullableString,
  certificateNumberingSnapshot: jsonRecordSchema.nullable(),
  organizationId: z.string(),
  unitId: z.number(),
  customerId: z.number(),
  assetId: z.number(),
  serviceId: z.number(),
  technicianId: nullableString,
  methodSnapshot: jobMethodSnapshotSchema,
  assetSnapshot: jobAssetSnapshotSchema.nullable(),
  status: jobStatusSchema,
  visitId: nullableNumber,
  sourceServiceOrderId: nullableNumber,
  dueDate: nullableTimestamp,
  performedAt: nullableTimestamp,
  data: jsonRecordSchema.nullable(),
  results: jsonRecordSchema.nullable(),
  asFoundConformity: asFoundConformitySchema.nullable(),
  asFoundMargins: z.array(z.number()).nullable(),
  scopeComplianceStatus: scopeComplianceStatusSchema.nullable(),
  scopeComplianceFindings: z.array(scopeComplianceFindingSchema).nullable(),
  scopeOverrideJustification: nullableString,
  methodDeviations: nullableString,
  standardsSnapshot: z.array(jobStandardSnapshotSchema).nullable(),
  environmentalSnapshot: jobEnvironmentalSnapshotSchema.nullable(),
  calibrationLocationSnapshot: jobCalibrationLocationSnapshotSchema.nullable(),
  calibrationPhaseSnapshot: jobCalibrationPhaseSnapshotSchema.nullable(),
  certificateTemplateSnapshot: jsonRecordSchema.nullable(),
  certificateUrl: nullableString,
  labelUrl: nullableString,
  verificationToken: z.string(),
  createdAt: isoTimestamp,
  createdBy: z.string(),
  updatedAt: isoTimestamp,
  approvedBy: nullableString,
  approvedAt: nullableTimestamp,
  rejectedBy: nullableString,
  rejectedAt: nullableTimestamp,
  rejectionReason: nullableString,
  renderFailure: certificateRenderFailureSchema.nullable(),
  supersedesId: nullableNumber,
  supersededById: nullableNumber,
  amendmentNumber: nullableNumber,
  amendmentReason: nullableString,
  supersededAt: nullableTimestamp,
  signatureMetadata: z.unknown(),
  signatureVerdict: z.unknown(),
});
export type JobRow = z.infer<typeof jobRowSchema>;

export const jobExecutionWarningSchema = z.object({
  code: z.literal("standard_no_longer_valid"),
  reason: z.enum(["standard_deleted", "standard_inactive", "standard_expired"]),
  standardIds: z.array(z.number()),
  standardNames: z.array(z.string()),
});
export type JobExecutionWarning = z.infer<typeof jobExecutionWarningSchema>;

export const jobMutationResponseSchema = z.object({
  message: z.string(),
  data: jobRowSchema,
  warnings: z.array(jobExecutionWarningSchema).optional(),
});
export type JobMutationResponse = z.infer<typeof jobMutationResponseSchema>;

export const jobExecutionResponseSchema = jobMutationResponseSchema.extend({
  data: jobRowSchema.pick({
    id: true,
    jobId: true,
    status: true,
    unitId: true,
    customerId: true,
    assetId: true,
    serviceId: true,
    technicianId: true,
    methodSnapshot: true,
    dueDate: true,
    performedAt: true,
    data: true,
    results: true,
    standardsSnapshot: true,
    environmentalSnapshot: true,
    calibrationLocationSnapshot: true,
    calibrationPhaseSnapshot: true,
    methodDeviations: true,
    certificateUrl: true,
    createdAt: true,
    updatedAt: true,
  }),
});
export type JobExecutionResponse = z.infer<typeof jobExecutionResponseSchema>;

export const jobAmendResponseSchema = z.object({
  message: z.string(),
  originalJob: z.object({
    id: z.number(),
    jobId: z.string(),
    status: z.literal("APPROVED"),
  }),
  amendedJob: z.object({
    id: z.number(),
    publicId: z.string(),
    jobId: z.string(),
    status: z.literal("DRAFT"),
    amendmentNumber: z.number(),
  }),
});
export type JobAmendResponse = z.infer<typeof jobAmendResponseSchema>;

export const jobWithdrawCertificateResponseSchema = z.object({
  message: z.string(),
  job: z.object({
    id: z.number(),
    jobId: z.string(),
    status: jobStatusSchema,
  }),
  certificateStatus: z.literal("WITHDRAWN"),
  withdrawnAt: isoTimestamp,
});
export type JobWithdrawCertificateResponse = z.infer<
  typeof jobWithdrawCertificateResponseSchema
>;

export const jobTechniciansResponseSchema = z.object({
  data: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      role: z.string(),
    }),
  ),
});
export type JobTechniciansResponse = z.infer<
  typeof jobTechniciansResponseSchema
>;

export const jobDownloadUrlResponseSchema = z.object({ url: z.string() });
export type JobDownloadUrlResponse = z.infer<
  typeof jobDownloadUrlResponseSchema
>;

export const jobCreateResponseSchema = jobRowSchema;
export type JobCreateResponse = z.infer<typeof jobCreateResponseSchema>;

const jobOotNonConformanceSchema = z.object({
  id: z.number(),
  ncNumber: z.string(),
  organizationId: z.string(),
  jobId: nullableNumber,
  type: NonConformanceTypeSchema,
  triggerSource: z
    .enum(["manual", "as_found_verdict", "standard_recall"])
    .nullable(),
  description: z.string(),
  detectedBy: z.string(),
  detectedAt: isoTimestamp,
  status: NonConformanceStatusSchema,
  capaId: nullableNumber,
  createdBy: z.string(),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
});

const jobOotNotificationSchema = z.object({
  id: z.number(),
  organizationId: z.string(),
  ncId: z.number(),
  jobId: z.number(),
  recallId: nullableNumber,
  certificateNumber: nullableString,
  recipientName: nullableString,
  recipientEmail: nullableString,
  affectedScope: nullableString,
  status: z.enum(OOT_NOTIFICATION_STATUSES),
  sentAt: nullableTimestamp,
  acknowledgedAt: nullableTimestamp,
  approvedBy: z.string(),
  createdAt: isoTimestamp,
  updatedAt: isoTimestamp,
});

export const jobFlagOotResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    nc: jobOotNonConformanceSchema,
    notification: jobOotNotificationSchema.nullable(),
  }),
});
export type JobFlagOotResponse = z.infer<typeof jobFlagOotResponseSchema>;

export const jobGenerateLabelResponseSchema = z.object({
  message: z.string(),
  jobId: z.number(),
});
export type JobGenerateLabelResponse = z.infer<
  typeof jobGenerateLabelResponseSchema
>;

export const JOB_ACTIVITY_CHANNELS = [
  "desktop_sync",
  "public_api",
  "api_key",
  "worker",
] as const;

export const jobActivityChangeSchema = z.object({
  field: z.string(),
  from: z.string().nullable(),
  to: z.string().nullable(),
});
export type JobActivityChange = z.infer<typeof jobActivityChangeSchema>;

const submissionScopeVerdicts = [
  "outside",
  "partly_outside",
  "unverified",
] as const;

export const jobActivityFactSchema = z.discriminatedUnion("key", [
  z.object({ key: z.literal("amendment_opened"), amendmentCode: z.string() }),
  z.object({
    key: z.literal("amendment_canceled"),
    amendmentCode: z.string(),
  }),
  z.object({ key: z.literal("superseded_by"), replacementCode: z.string() }),
  z.object({ key: z.literal("approval_reverted") }),
  z.object({ key: z.literal("environment_out_of_limits") }),
  z.object({
    key: z.literal("submitted_scope"),
    verdict: z.enum(submissionScopeVerdicts),
    belowCmc: z.boolean(),
  }),
  z.object({ key: z.literal("backdated"), days: z.number() }),
  z.object({
    key: z.literal("standards_judged_at_execution"),
    performedAt: z.string(),
    standardNames: z.array(z.string()),
  }),
  z.object({
    key: z.literal("approved_outside_scope"),
    verdict: z.enum(submissionScopeVerdicts),
  }),
  z.object({ key: z.literal("removed_from_visit"), visitId: z.number() }),
  z.object({
    key: z.literal("render_failed"),
    failure: certificateRenderFailureSchema,
  }),
]);
export type JobActivityFact = z.infer<typeof jobActivityFactSchema>;

export const jobActivityEntrySchema = z.object({
  id: z.number(),
  chainSeq: z.number().nullable(),
  action: z.string(),
  performedAt: z.string(),
  actor: z.object({ id: z.string(), name: z.string().nullable() }),
  reason: z.string().nullable(),
  status: z
    .object({ from: z.string().nullable(), to: z.string().nullable() })
    .nullable(),
  changes: z.array(jobActivityChangeSchema),
  changedFields: z.array(z.string()),
  facts: z.array(jobActivityFactSchema),
  channel: z.enum(JOB_ACTIVITY_CHANNELS).nullable(),
  certificateInputSha256: z.string().nullable(),
  signed: z.boolean().nullable(),
  commentId: z.number().nullable(),
});
export type JobActivityEntry = z.infer<typeof jobActivityEntrySchema>;

export const JOB_AUDIT_CHAIN_STATES = [
  "intact",
  "broken",
  "unchained",
] as const;
export type JobAuditChainState = (typeof JOB_AUDIT_CHAIN_STATES)[number];

export const jobAuditChainSchema = z.object({
  state: z.enum(JOB_AUDIT_CHAIN_STATES),
  links: z.number(),
  firstBreakSeq: z.number().nullable(),
});
export type JobAuditChain = z.infer<typeof jobAuditChainSchema>;

export const jobActivityResponseSchema = z.object({
  data: z.array(jobActivityEntrySchema),
  chain: jobAuditChainSchema,
});
export type JobActivityResponse = z.infer<typeof jobActivityResponseSchema>;
