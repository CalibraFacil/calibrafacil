import { METHOD_DIAGNOSTIC_CODES } from "./diagnostic-codes";
import { isDecimalText, type DecimalText } from "@calibra-facil/math-engine";
import {
  ACCEPTANCE_CRITERION_SEVERITIES,
  FORMULA_REPORTING_GROUPS,
  FORMULA_REPORTING_ROLES,
  isDecimalStrictlyBetweenZeroAndOne,
  isPositiveDecimal,
  MASS_COMPOSITION_OPTION_SOURCES,
  MASS_COMPOSITION_QUANTITY_MODES,
  MASS_COMPOSITION_REFERENCE_BASES,
  MASS_COMPOSITION_UNCERTAINTY_MODES,
  MASS_UNITS,
  DEGREES_OF_FREEDOM_RULES,
  DOMINANT_CONTRIBUTION_COVERAGES,
  MEASUREMENT_MODEL_REPORTING_ROLES,
  METHOD_COLUMN_PHASES,
  METHOD_QUANTITY_KINDS,
  METHOD_QUANTITY_RELATIONSHIP_KINDS,
  METHOD_TABLE_COLUMN_ROLES,
  METHOD_TABLE_ROLES,
  METHOD_TABLE_COLUMN_TYPES,
} from "@calibra-facil/shared";
import { CALIBRATION_PHASE_MODES } from "@calibra-facil/shared/calibration-record";
import { z } from "zod";
import { METHOD_ENGINE_PACKAGE_NAME } from "./engine";
import type {
  CompiledMethod,
  CompiledValue,
  MethodPreviewScenario,
  PlanListItem,
  PlanReference,
  PlanSeries,
  PlanStep,
} from "./types";

const SafeKeySchema = z
  .string()
  .trim()
  .min(1)
  .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/);

const MethodValueSchema = z.union([
  z.string().trim().min(1),
  z.number().finite(),
]);

const SafeMetadataValueSchema = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

const SafeMetadataSchema = z
  .record(z.string(), SafeMetadataValueSchema)
  .default({});

const BaseInputSchema = z.object({
  key: SafeKeySchema,
  label: z.string().trim().min(1),
  unit: z.string().trim().optional(),
  required: z.boolean().default(false),
  metadata: SafeMetadataSchema.optional(),
});

const ScalarInputSchema = BaseInputSchema.extend({
  kind: z.literal("scalar"),
  quantityKind: z.enum(METHOD_QUANTITY_KINDS).optional(),
  defaultValue: MethodValueSchema.optional(),
  constraints: z
    .object({
      min: z.number().finite().optional(),
      max: z.number().finite().optional(),
      integer: z.boolean().optional(),
    })
    .strict()
    .optional(),
}).strict();

const RepeatedObservationInputSchema = BaseInputSchema.extend({
  kind: z.literal("repeated_observation"),
  minCount: z.number().int().min(1),
  maxCount: z.number().int().min(1).optional(),
  typeA: z
    .object({
      enabled: z.boolean(),
      minDegreesOfFreedom: z.number().finite().positive().optional(),
    })
    .strict()
    .optional(),
})
  .strict()
  .refine((input) => !input.maxCount || input.maxCount >= input.minCount, {
    message: "maxCount must be greater than or equal to minCount",
    path: ["maxCount"],
  });

const TableColumnSchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    type: z.enum(METHOD_TABLE_COLUMN_TYPES),
    unit: z.string().trim().optional(),
    role: z.enum(METHOD_TABLE_COLUMN_ROLES).optional(),
    quantityKind: z.enum(METHOD_QUANTITY_KINDS).optional(),
    phase: z.enum(METHOD_COLUMN_PHASES).optional(),
    includeInCertificate: z.boolean().optional(),
    massComposition: z
      .object({
        targetUnit: z.enum(MASS_UNITS).optional(),
        optionSource: z.enum(MASS_COMPOSITION_OPTION_SOURCES).optional(),
        targetColumns: z
          .object({
            certifiedValue: SafeKeySchema.optional(),
            compositionLabel: SafeKeySchema.optional(),
            expandedUncertainty: SafeKeySchema.optional(),
            standardUncertainty: SafeKeySchema.optional(),
            maxError: SafeKeySchema.optional(),
            drift: SafeKeySchema.optional(),
            buoyancy: SafeKeySchema.optional(),
          })
          .strict()
          .optional(),
        uncertaintyMode: z.enum(MASS_COMPOSITION_UNCERTAINTY_MODES).optional(),
        quantityMode: z.enum(MASS_COMPOSITION_QUANTITY_MODES).optional(),
        referenceBasis: z.enum(MASS_COMPOSITION_REFERENCE_BASES).optional(),
      })
      .strict()
      .optional(),
    standardValue: z
      .object({
        matchBy: z.enum(["nominal"]).optional(),
        targetColumns: z
          .object({
            value: SafeKeySchema.optional(),
            expandedUncertainty: SafeKeySchema.optional(),
            coverageFactor: SafeKeySchema.optional(),
            drift: SafeKeySchema.optional(),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
    required: z.boolean().optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict();

const TableInputSchema = z
  .object({
    kind: z.literal("table"),
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    role: z.enum(METHOD_TABLE_ROLES).optional(),
    pointColumn: SafeKeySchema.optional(),
    minRows: z.number().int().min(0).optional(),
    maxRows: z.number().int().min(1).optional(),
    columns: z.array(TableColumnSchema).min(1),
    required: z.boolean().optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict()
  .refine((input) => !input.maxRows || (input.minRows ?? 0) <= input.maxRows, {
    message: "maxRows must be greater than or equal to minRows",
    path: ["maxRows"],
  });

const SelectInputSchema = BaseInputSchema.extend({
  kind: z.literal("select"),
  options: z.array(z.string().trim().min(1)).min(1),
  defaultValue: z.string().trim().optional(),
}).strict();

const BooleanInputSchema = BaseInputSchema.extend({
  kind: z.literal("boolean"),
  defaultValue: z.boolean().optional(),
}).strict();

const TextInputSchema = BaseInputSchema.extend({
  kind: z.literal("text"),
  defaultValue: z.string().optional(),
}).strict();

const MethodInputSchema = z.discriminatedUnion("kind", [
  ScalarInputSchema,
  RepeatedObservationInputSchema,
  TableInputSchema,
  SelectInputSchema,
  BooleanInputSchema,
  TextInputSchema,
]);

const FormulaScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("scalar") }).strict(),
  z
    .object({
      kind: z.literal("table_row"),
      tableKey: SafeKeySchema,
    })
    .strict(),
]);

const QuantitySourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("input"), key: SafeKeySchema }).strict(),
  z.object({ kind: z.literal("formula"), key: SafeKeySchema }).strict(),
  z
    .object({
      kind: z.literal("table_column"),
      tableKey: SafeKeySchema,
      columnKey: SafeKeySchema,
    })
    .strict(),
  z.object({ kind: z.literal("constant"), value: MethodValueSchema }).strict(),
]);

const FormulaReportingSchema = z
  .object({
    includeInCertificate: z.boolean().optional(),
    role: z.enum(FORMULA_REPORTING_ROLES).optional(),
    group: z.enum(FORMULA_REPORTING_GROUPS).optional(),
    phase: z.enum(["before", "after"]).optional(),
  })
  .strict();

const MeasurementModelReportingSchema = z
  .object({
    includeInCertificate: z.boolean().optional(),
    role: z.enum(MEASUREMENT_MODEL_REPORTING_ROLES).optional(),
    phase: z.enum(["before", "after"]).optional(),
  })
  .strict();

const MethodFormulaSchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    expression: z.string().trim().min(1),
    scope: FormulaScopeSchema.optional(),
    outputUnit: z.string().trim().optional(),
    outputKind: z
      .enum([
        "correction",
        "error",
        "derived_quantity",
        "display",
        "intermediate",
      ])
      .optional(),
    required: z.boolean().default(true),
    dependencies: z.array(SafeKeySchema).optional(),
    reporting: FormulaReportingSchema.optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict();

const HalfWidthSchema = { halfWidth: MethodValueSchema };
const LimitsSchema = {
  limits: z
    .object({ lower: MethodValueSchema, upper: MethodValueSchema })
    .strict(),
};
const BoundedKindSchema = z.enum(["rectangular", "triangular", "uShaped"]);

const MethodUncertaintySchema = z.union([
  z
    .object({
      kind: z.literal("standard"),
      standardUncertainty: MethodValueSchema,
    })
    .strict(),
  z
    .object({ kind: z.literal("standard"), variance: MethodValueSchema })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      observations: z.discriminatedUnion("kind", [
        z
          .object({ kind: z.literal("series"), inputKey: SafeKeySchema })
          .strict(),
        z
          .object({
            kind: z.literal("values"),
            sources: z.array(QuantitySourceSchema).min(2),
          })
          .strict(),
      ]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      standardDeviation: MethodValueSchema,
      averagedReadings: MethodValueSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      variance: MethodValueSchema,
      averagedReadings: MethodValueSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      pooled: SafeKeySchema,
      averagedReadings: MethodValueSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("normal"),
      expandedUncertainty: MethodValueSchema,
      coverageFactor: MethodValueSchema,
    })
    .strict(),
  z.object({ kind: BoundedKindSchema, ...HalfWidthSchema }).strict(),
  z.object({ kind: BoundedKindSchema, ...LimitsSchema }).strict(),
  z
    .object({
      kind: z.literal("custom"),
      divisor: MethodValueSchema,
      ...HalfWidthSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("custom"),
      divisor: MethodValueSchema,
      ...LimitsSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("trapezoidal"),
      beta: MethodValueSchema,
      ...HalfWidthSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("trapezoidal"),
      beta: MethodValueSchema,
      ...LimitsSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("curvilinearTrapezoid"),
      limitHalfWidth: MethodValueSchema,
      ...HalfWidthSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("curvilinearTrapezoid"),
      limitHalfWidth: MethodValueSchema,
      ...LimitsSchema,
    })
    .strict(),
  z
    .object({ kind: z.literal("measurementModel"), key: SafeKeySchema })
    .strict(),
]);

const MethodPooledRepeatabilitySchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    unit: z.string().trim().optional(),
    standardDeviation: MethodValueSchema,
    degreesOfFreedom: MethodValueSchema,
    basis: z.string().trim().min(1),
  })
  .strict();

const MethodQuantitySchema = z
  .object({
    symbol: SafeKeySchema,
    label: z.string().trim().min(1).optional(),
    source: QuantitySourceSchema.optional(),
    unit: z.string().trim().optional(),
    uncertainty: MethodUncertaintySchema,
    degreesOfFreedom: MethodValueSchema.optional(),
    sensitivity: MethodValueSchema.optional(),
    shared: z.boolean().optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict()
  .refine(
    (quantity) =>
      quantity.source !== undefined ||
      quantity.uncertainty.kind === "measurementModel" ||
      (quantity.uncertainty.kind === "typeA" &&
        "observations" in quantity.uncertainty),
    {
      message:
        "a quantity needs a source unless its uncertainty is a Type A series whose readings are the ones averaged",
      path: ["source"],
    },
  );

const MethodRelationshipSchema = z
  .object({
    kind: z.enum(METHOD_QUANTITY_RELATIONSHIP_KINDS),
    between: z.tuple([SafeKeySchema, SafeKeySchema]),
    value: MethodValueSchema,
  })
  .strict();

const ProbabilitySchema = z
  .union([z.string().trim(), z.number().finite()])
  .refine(isDecimalStrictlyBetweenZeroAndOne, {
    message: "coverageProbability must be a decimal strictly between 0 and 1",
  });

const MethodCoverageSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("probability"),
      probability: z
        .string()
        .trim()
        .refine(isDecimalStrictlyBetweenZeroAndOne, {
          message:
            "coverage.probability must be decimal text strictly between 0 and 1",
        }),
      degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("factor"),
      factor: z.string().trim().refine(isPositiveDecimal, {
        message: "coverage.factor must be positive decimal text",
      }),
      probability: z
        .string()
        .trim()
        .refine(isDecimalStrictlyBetweenZeroAndOne, {
          message:
            "coverage.probability must be decimal text strictly between 0 and 1: the probability the fixed factor is stated to give",
        }),
    })
    .strict(),
]);

const MeasurementModelBaseSchema = z.object({
  key: SafeKeySchema,
  label: z.string().trim().min(1),
  scope: FormulaScopeSchema.optional(),
  measurand: SafeKeySchema,
  expression: z.string().trim().min(1),
  quantities: z.array(MethodQuantitySchema).min(1),
  relationships: z.array(MethodRelationshipSchema).optional(),
  outputUnit: z.string().trim().optional(),
  reporting: MeasurementModelReportingSchema.optional(),
  metadata: SafeMetadataSchema.optional(),
});

const MethodMeasurementModelSchema = z.union([
  MeasurementModelBaseSchema.extend({
    coverageProbability: ProbabilitySchema,
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES).optional(),
    dominantContributionCoverage: z
      .enum(DOMINANT_CONTRIBUTION_COVERAGES)
      .optional(),
  }).strict(),
  MeasurementModelBaseSchema.extend({
    coverageFactor: MethodValueSchema,
    coverageFactorProbability: ProbabilitySchema,
  }).strict(),
]);

const CurveFitSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("column"), columnKey: SafeKeySchema }).strict(),
  z.object({ kind: z.literal("formula"), key: SafeKeySchema }).strict(),
  z.object({ kind: z.literal("model"), key: SafeKeySchema }).strict(),
]);

const CURVE_FIT_UNCERTAINTIES = ["stated", "residuals"] as const;

const CurveFitReportingSchema = z
  .object({ includeInCertificate: z.boolean() })
  .strict();

const MethodCurveFitSchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    tableKey: SafeKeySchema,
    x: CurveFitSourceSchema,
    y: CurveFitSourceSchema,
    uncertainty: z.enum(CURVE_FIT_UNCERTAINTIES),
    degree: z.number().int(),
    intercept: z.boolean(),
    center: MethodValueSchema.optional(),
    evaluateAt: z.array(MethodValueSchema).optional(),
    coverageProbability: ProbabilitySchema,
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES),
    sharedQuantities: z.array(SafeKeySchema).optional(),
    xUnit: z.string().trim().optional(),
    outputUnit: z.string().trim().optional(),
    reporting: CurveFitReportingSchema.optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict();

const MethodAcceptanceCriterionSchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    expression: z.string().trim().min(1),
    severity: z.enum(ACCEPTANCE_CRITERION_SEVERITIES),
    message: z.string().trim().min(1),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict();

const CalibrationPhaseSnapshotSchema = z
  .object({
    blocks: z.record(
      z.string(),
      z
        .object({
          mode: z.enum(CALIBRATION_PHASE_MODES),
          reason: z.string().trim().optional().nullable(),
        })
        .strict(),
    ),
    recordedAt: z.string().optional(),
    recordedBy: z.string().optional(),
  })
  .strict();

const ExpectedFigureSchema = z.union([
  MethodValueSchema,
  z.array(MethodValueSchema),
]);

const MethodPreviewScenarioSchema = z
  .object({
    key: SafeKeySchema,
    label: z.string().trim().min(1),
    inputs: z.record(z.string(), z.unknown()),
    calibrationPhases: CalibrationPhaseSnapshotSchema.optional(),
    expected: z
      .object({
        formulas: z.record(z.string(), ExpectedFigureSchema).optional(),
        measurementModels: z
          .record(
            z.string(),
            z
              .object({
                estimate: ExpectedFigureSchema.optional(),
                standardUncertainty: ExpectedFigureSchema.optional(),
                expandedUncertainty: ExpectedFigureSchema.optional(),
                coverageFactor: ExpectedFigureSchema.optional(),
                effectiveDegreesOfFreedom: ExpectedFigureSchema.optional(),
              })
              .strict(),
          )
          .optional(),
      })
      .strict()
      .optional(),
    expectFailure: z.boolean().optional(),
  })
  .strict();

export const MethodDraftSchema = z
  .object({
    id: SafeKeySchema,
    version: z.number().int().min(1),
    status: z.enum([
      "draft",
      "ready_for_review",
      "under_review",
      "published",
      "superseded",
      "deprecated",
      "archived",
    ]),
    name: z.string().trim().min(2),
    description: z.string().trim().optional(),
    assetTypeId: z.string().trim().optional(),
    discipline: z.string().trim().optional(),
    inputs: z.array(MethodInputSchema).default([]),
    formulas: z.array(MethodFormulaSchema).default([]),
    coverage: MethodCoverageSchema.optional(),
    measurementModels: z.array(MethodMeasurementModelSchema).default([]),
    pooledRepeatabilities: z.array(MethodPooledRepeatabilitySchema).optional(),
    curveFits: z.array(MethodCurveFitSchema).optional(),
    acceptanceCriteria: z.array(MethodAcceptanceCriterionSchema).default([]),
    previewScenarios: z.array(MethodPreviewScenarioSchema).default([]),
    metadata: SafeMetadataSchema.default({}),
  })
  .strict();

const DecimalTextSchema = z.custom<DecimalText>(
  (value) => typeof value === "string" && isDecimalText(value),
);

const MethodDiagnosticSchema = z
  .object({
    code: z.enum(METHOD_DIAGNOSTIC_CODES),
    severity: z.enum(["info", "warning", "error"]),
    message: z.string(),
    path: z.string().optional(),
    details: z.record(z.string(), SafeMetadataValueSchema).optional(),
  })
  .strict();

const PlanReferenceSchema: z.ZodType<PlanReference> = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("value"), name: z.string() }).strict(),
    z
      .object({
        kind: z.literal("count"),
        table: z.string(),
        column: z.string(),
      })
      .strict(),
    z
      .object({
        kind: z.literal("cell"),
        table: z.string(),
        column: z.string(),
      })
      .strict(),
    z.object({ kind: z.literal("step"), name: z.string() }).strict(),
    z
      .object({
        kind: z.literal("rowStep"),
        table: z.string(),
        name: z.string(),
      })
      .strict(),
    z.object({ kind: z.literal("model"), name: z.string() }).strict(),
  ],
);

const PlanSeriesSchema: z.ZodType<PlanSeries> = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("observations"), input: z.string() }).strict(),
  z
    .object({
      kind: z.literal("column"),
      table: z.string(),
      column: z.string(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("rowSteps"),
      table: z.string(),
      name: z.string(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("rowModels"),
      table: z.string(),
      name: z.string(),
    })
    .strict(),
]);

const PlanListItemSchema: z.ZodType<PlanListItem> = z.discriminatedUnion(
  "kind",
  [
    z
      .object({ kind: z.literal("reference"), reference: PlanReferenceSchema })
      .strict(),
    z.object({ kind: z.literal("series"), series: PlanSeriesSchema }).strict(),
    z.object({ kind: z.literal("literal"), value: DecimalTextSchema }).strict(),
  ],
);

const PlanScopeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("scalar") }).strict(),
  z.object({ kind: z.literal("row"), table: z.string() }).strict(),
]);

const PlanActivationSchema = z
  .object({
    phaseBlock: z.string(),
    phase: z.enum(["before", "after"]).optional(),
  })
  .strict();

const PlanOriginSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("formula"), key: z.string() }).strict(),
  z.object({ kind: z.literal("statistic"), input: z.string() }).strict(),
  z.object({ kind: z.literal("aggregate"), owner: z.string() }).strict(),
  z
    .object({
      kind: z.literal("modelField"),
      model: z.string(),
      field: z.string(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("criterion"),
      key: z.string(),
      side: z.enum(["left", "right"]),
    })
    .strict(),
]);

const PlanStepSchema: z.ZodType<PlanStep> = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("formula"),
      name: z.string(),
      scope: PlanScopeSchema,
      formula: z.string(),
      references: z.record(z.string(), PlanReferenceSchema),
      activation: PlanActivationSchema.optional(),
      origin: PlanOriginSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("aggregate"),
      name: z.string(),
      scope: PlanScopeSchema,
      reduce: z.enum(["mean", "std", "min", "max", "first", "count"]),
      ddof: z.number().int().min(0),
      items: z.array(PlanListItemSchema),
      activation: PlanActivationSchema.optional(),
      origin: PlanOriginSchema,
    })
    .strict(),
]);

const CriterionOperatorSchema = z.enum(["<", "<=", ">", ">=", "==", "!="]);

const EvaluationPlanSchema = z
  .object({
    formulaSteps: z.array(PlanStepSchema),
    models: z.array(
      z
        .object({
          key: z.string(),
          activation: PlanActivationSchema.optional(),
        })
        .strict(),
    ),
    jointGroups: z
      .array(
        z
          .object({
            key: z.string(),
            scope: PlanScopeSchema,
            measurands: z.array(z.string()),
            evaluated: z.array(z.string()),
            symbols: z.record(z.string(), z.record(z.string(), z.string())),
          })
          .strict(),
      )
      .optional(),
    criterionSteps: z.array(PlanStepSchema),
    criteria: z.array(
      z
        .object({
          key: z.string(),
          operator: CriterionOperatorSchema,
          left: z.string(),
          right: z.string(),
          stage: z.enum(["formulas", "afterModels"]),
          activation: PlanActivationSchema.optional(),
        })
        .strict(),
    ),
  })
  .strict();

const CompiledValueSchema: z.ZodType<CompiledValue> = z.discriminatedUnion(
  "kind",
  [
    z.object({ kind: z.literal("decimal"), value: DecimalTextSchema }).strict(),
    z.object({ kind: z.literal("infinity") }).strict(),
    z
      .object({ kind: z.literal("reference"), reference: PlanReferenceSchema })
      .strict(),
  ],
);

const CompiledBoundSchema = z.discriminatedUnion("kind", [
  z
    .object({ kind: z.literal("halfWidth"), halfWidth: CompiledValueSchema })
    .strict(),
  z
    .object({
      kind: z.literal("limits"),
      lower: CompiledValueSchema,
      upper: CompiledValueSchema,
    })
    .strict(),
]);

const CompiledUncertaintySchema = z.union([
  z
    .object({
      kind: z.literal("standard"),
      standardUncertainty: CompiledValueSchema,
    })
    .strict(),
  z
    .object({ kind: z.literal("standard"), variance: CompiledValueSchema })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      spread: z
        .object({
          kind: z.enum(["standardDeviation", "variance"]),
          value: CompiledValueSchema,
        })
        .strict(),
      averagedReadings: CompiledValueSchema,
      pooled: z.string().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("typeA"),
      observations: z.discriminatedUnion("kind", [
        z
          .object({ kind: z.literal("series"), series: PlanSeriesSchema })
          .strict(),
        z
          .object({
            kind: z.literal("values"),
            values: z.array(CompiledValueSchema),
          })
          .strict(),
      ]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("normal"),
      expandedUncertainty: CompiledValueSchema,
      coverageFactor: CompiledValueSchema,
    })
    .strict(),
  z.object({ kind: BoundedKindSchema, bound: CompiledBoundSchema }).strict(),
  z
    .object({
      kind: z.literal("custom"),
      divisor: CompiledValueSchema,
      bound: CompiledBoundSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("trapezoidal"),
      beta: CompiledValueSchema,
      bound: CompiledBoundSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("curvilinearTrapezoid"),
      limitHalfWidth: CompiledValueSchema,
      bound: CompiledBoundSchema,
    })
    .strict(),
  z.object({ kind: z.literal("measurementModel"), model: z.string() }).strict(),
]);

const CompiledQuantitySchema = z
  .object({
    symbol: z.string(),
    label: z.string().optional(),
    estimate: CompiledValueSchema.optional(),
    uncertainty: CompiledUncertaintySchema,
    degreesOfFreedom: CompiledValueSchema.optional(),
    sensitivity: CompiledValueSchema.optional(),
    unit: z.string().optional(),
    shared: z.boolean().optional(),
  })
  .strict();

const CompiledFormulaSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    expression: z.string(),
    scope: FormulaScopeSchema.optional(),
    normalForm: z.string(),
    formulaFingerprint: z.string(),
    variables: z.array(z.string()),
    outputUnit: z.string().optional(),
    outputKind: MethodFormulaSchema.shape.outputKind,
    reporting: FormulaReportingSchema.optional(),
    metadata: z.record(z.string(), SafeMetadataValueSchema).optional(),
  })
  .strict();

const CompiledCurveFitSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    tableKey: z.string(),
    x: CurveFitSourceSchema,
    y: CurveFitSourceSchema,
    uncertainty: z.enum(CURVE_FIT_UNCERTAINTIES),
    degree: z.number().int(),
    intercept: z.boolean(),
    center: DecimalTextSchema,
    evaluateAt: z.array(DecimalTextSchema),
    coverageProbability: DecimalTextSchema,
    degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES),
    sharedQuantities: z.array(z.string()),
    xUnit: z.string().optional(),
    outputUnit: z.string().optional(),
    reporting: CurveFitReportingSchema.optional(),
    metadata: SafeMetadataSchema.optional(),
  })
  .strict();

const CompiledMeasurementModelSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    measurand: z.string(),
    scope: FormulaScopeSchema.optional(),
    expression: z.string(),
    normalForm: z.string(),
    variables: z.array(z.string()),
    modelFingerprint: z.string(),
    quantities: z.array(CompiledQuantitySchema),
    relationships: z.array(
      z
        .object({
          kind: z.enum(METHOD_QUANTITY_RELATIONSHIP_KINDS),
          between: z.tuple([z.string(), z.string()]),
          value: CompiledValueSchema,
        })
        .strict(),
    ),
    coverage: z.discriminatedUnion("kind", [
      z
        .object({
          kind: z.literal("probability"),
          probability: DecimalTextSchema,
          degreesOfFreedomRule: z.enum(DEGREES_OF_FREEDOM_RULES),
          dominantContributionCoverage: z.enum(DOMINANT_CONTRIBUTION_COVERAGES),
        })
        .strict(),
      z
        .object({
          kind: z.literal("factor"),
          factor: CompiledValueSchema,
          probability: DecimalTextSchema,
        })
        .strict(),
    ]),
    outputUnit: z.string().optional(),
    reporting: MeasurementModelReportingSchema.optional(),
    metadata: z.record(z.string(), SafeMetadataValueSchema).optional(),
  })
  .strict();

const NormalizedAcceptanceCriterionSchema = z
  .object({
    key: z.string(),
    label: z.string(),
    expression: z.string(),
    severity: z.enum(ACCEPTANCE_CRITERION_SEVERITIES),
    message: z.string(),
    metadata: z.record(z.string(), SafeMetadataValueSchema).optional(),
    normalForm: z.string(),
    variables: z.array(z.string()),
    criterionFingerprint: z.string(),
  })
  .strict();

const CompiledMethodSchema = z
  .object({
    methodId: z.string(),
    methodVersion: z.number(),
    status: z.literal("compiled"),
    engine: z
      .object({
        packageName: z.literal(METHOD_ENGINE_PACKAGE_NAME),
        engineVersion: z.string(),
        contractVersion: z.string(),
        moduleSha256: z.string().regex(/^[0-9a-f]{64}$/),
        moduleVerified: z.boolean(),
      })
      .strict(),
    coreVersion: z.string(),
    normalizedMethodJson: z.string(),
    methodFingerprint: z.string(),
    inputs: z.array(MethodInputSchema),
    formulas: z.array(CompiledFormulaSchema),
    measurementModels: z.array(CompiledMeasurementModelSchema),
    pooledRepeatabilities: z.array(MethodPooledRepeatabilitySchema).optional(),
    curveFits: z.array(CompiledCurveFitSchema).optional(),
    acceptanceCriteria: z.array(NormalizedAcceptanceCriterionSchema),
    coverage: MethodCoverageSchema.optional(),
    plan: EvaluationPlanSchema,
    diagnostics: z.array(MethodDiagnosticSchema),
  })
  .strict();

export function parseCompiledMethod(value: unknown): CompiledMethod | null {
  const parsed = CompiledMethodSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseMethodPreviewScenario(
  value: unknown,
): MethodPreviewScenario | null {
  const parsed = MethodPreviewScenarioSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
