import type { MethodDiagnosticCode } from "./diagnostic-codes";
import type { StatedResult } from "./stated-result";
import type {
  DecimalText,
  DegreesOfFreedomText,
  Diagnostic,
  ModelResult,
} from "@calibra-facil/math-engine";
import type { CalibrationPhaseMode } from "@calibra-facil/shared/calibration-record";
import type {
  DegreesOfFreedomRule,
  DominantContributionCoverage,
  DominantDistribution,
  FormulaReportingRole,
  MeasurementModelReportingRole,
  MethodTableColumnRole,
  MethodTableRole,
} from "@calibra-facil/shared";
import type {
  EngineFailure,
  MethodEngine,
  MethodEngineIdentity,
} from "./engine";

export const METHOD_DEFINITION_CORE_VERSION = "1.0.0";

export type MethodValue = string | number;

export type SafeMetadataValue = string | number | boolean | null;
export type SafeMetadata = Record<string, SafeMetadataValue>;

export type CalibrationPhase = "before" | "after";
type CalibrationPhaseBlockSnapshot = {
  mode: CalibrationPhaseMode;
  reason?: string | null;
};

export type CalibrationPhaseSnapshot = {
  blocks: Record<string, CalibrationPhaseBlockSnapshot>;
  recordedAt?: string;
  recordedBy?: string;
};

export type MethodDraftStatus =
  | "draft"
  | "ready_for_review"
  | "under_review"
  | "published"
  | "superseded"
  | "deprecated"
  | "archived";

export type MethodDiagnosticSeverity = "info" | "warning" | "error";

export type CalculationCause =
  | { readonly kind: "engine"; readonly error: EngineFailure }
  | { readonly kind: "missing"; readonly name: string };

export type MethodDiagnostic = {
  code: MethodDiagnosticCode;
  severity: MethodDiagnosticSeverity;
  message: string;
  path?: string;
  details?: Record<string, SafeMetadataValue>;
  engine?: EngineFailure;
  cause?: CalculationCause;
};

type NumericConstraints = {
  min?: number;
  max?: number;
  integer?: boolean;
};

type QuantityKind =
  | "indication"
  | "reference"
  | "environment"
  | "correction"
  | "tolerance"
  | "uncertainty"
  | "resolution"
  | "other";

type ScalarInput = {
  kind: "scalar";
  key: string;
  label: string;
  quantityKind?: QuantityKind;
  unit?: string;
  required: boolean;
  defaultValue?: MethodValue;
  constraints?: NumericConstraints;
  metadata?: SafeMetadata;
};

type RepeatedObservationInput = {
  kind: "repeated_observation";
  key: string;
  label: string;
  unit?: string;
  minCount: number;
  maxCount?: number;
  required: boolean;
  typeA?: {
    enabled: boolean;
    minDegreesOfFreedom?: number;
  };
  metadata?: SafeMetadata;
};

type TableColumn = {
  key: string;
  label: string;
  type: "text" | "number";
  unit?: string;
  role?: MethodTableColumnRole;
  quantityKind?: QuantityKind;
  phase?: CalibrationPhase | "always";
  includeInCertificate?: boolean;
  massComposition?: {
    targetUnit?: "mg" | "g" | "kg";
    optionSource?: "certified_values" | "composition_profiles";
    targetColumns?: {
      certifiedValue?: string;
      compositionLabel?: string;
      expandedUncertainty?: string;
      standardUncertainty?: string;
      maxError?: string;
      drift?: string;
      buoyancy?: string;
    };
    uncertaintyMode?: "expanded_arithmetic" | "standard_arithmetic";
    quantityMode?: "linear_per_item_then_rss" | "profile_linear";
    referenceBasis?: "certificate" | "nominal_tolerance";
  };
  standardValue?: {
    matchBy?: "nominal";
    targetColumns?: {
      value?: string;
      expandedUncertainty?: string;
      coverageFactor?: string;
      drift?: string;
    };
  };
  required?: boolean;
  metadata?: SafeMetadata;
};

export type TableInput = {
  kind: "table";
  key: string;
  label: string;
  role?: MethodTableRole;
  pointColumn?: string;
  minRows?: number;
  maxRows?: number;
  columns: TableColumn[];
  required?: boolean;
  metadata?: SafeMetadata;
};

type SelectInput = {
  kind: "select";
  key: string;
  label: string;
  options: string[];
  required: boolean;
  defaultValue?: string;
  metadata?: SafeMetadata;
};

type BooleanInput = {
  kind: "boolean";
  key: string;
  label: string;
  required: boolean;
  defaultValue?: boolean;
  metadata?: SafeMetadata;
};

type TextInput = {
  kind: "text";
  key: string;
  label: string;
  required: boolean;
  defaultValue?: string;
  metadata?: SafeMetadata;
};

export type MethodInput =
  | ScalarInput
  | RepeatedObservationInput
  | TableInput
  | SelectInput
  | BooleanInput
  | TextInput;

export type FormulaScope =
  | { kind: "scalar" }
  | { kind: "table_row"; tableKey: string };

export type FormulaReporting = {
  includeInCertificate?: boolean;
  role?: FormulaReportingRole;
  group?: "calibration_result" | "uncertainty_budget" | "raw_calculation";
  phase?: CalibrationPhase;
};

export type MeasurementModelReporting = {
  includeInCertificate?: boolean;
  role?: MeasurementModelReportingRole;
  phase?: CalibrationPhase;
};

type FormulaOutputKind =
  | "correction"
  | "error"
  | "derived_quantity"
  | "display"
  | "intermediate";

export type MethodFormula = {
  key: string;
  label: string;
  expression: string;
  scope?: FormulaScope;
  outputUnit?: string;
  outputKind?: FormulaOutputKind;
  required: boolean;
  dependencies?: string[];
  reporting?: FormulaReporting;
  metadata?: SafeMetadata;
};

export type QuantitySource =
  | { kind: "input"; key: string }
  | { kind: "formula"; key: string }
  | { kind: "table_column"; tableKey: string; columnKey: string }
  | { kind: "constant"; value: MethodValue };

export type MethodBound =
  | { halfWidth: MethodValue; limits?: never }
  | { limits: { lower: MethodValue; upper: MethodValue }; halfWidth?: never };

export type MethodTypeAObservations =
  | { kind: "series"; inputKey: string }
  | { kind: "values"; sources: QuantitySource[] };

export type MethodTypeASpread =
  | { standardDeviation: MethodValue; variance?: never; pooled?: never }
  | { variance: MethodValue; standardDeviation?: never; pooled?: never }
  | { pooled: string; standardDeviation?: never; variance?: never };

export type MethodUncertainty =
  | { kind: "standard"; standardUncertainty: MethodValue; variance?: never }
  | { kind: "standard"; variance: MethodValue; standardUncertainty?: never }
  | {
      kind: "typeA";
      observations: MethodTypeAObservations;
      averagedReadings?: never;
      standardDeviation?: never;
      variance?: never;
      pooled?: never;
    }
  | ({
      kind: "typeA";
      averagedReadings: MethodValue;
      observations?: never;
    } & MethodTypeASpread)
  | {
      kind: "normal";
      expandedUncertainty: MethodValue;
      coverageFactor: MethodValue;
    }
  | ({ kind: "rectangular" | "triangular" | "uShaped" } & MethodBound)
  | ({ kind: "custom"; divisor: MethodValue } & MethodBound)
  | ({ kind: "trapezoidal"; beta: MethodValue } & MethodBound)
  | ({
      kind: "curvilinearTrapezoid";
      limitHalfWidth: MethodValue;
    } & MethodBound)
  | { kind: "measurementModel"; key: string };

export type MethodPooledRepeatability = {
  key: string;
  label: string;
  unit?: string;
  standardDeviation: MethodValue;
  degreesOfFreedom: MethodValue;
  basis: string;
};

export type MethodQuantity = {
  symbol: string;
  label?: string;
  source?: QuantitySource;
  unit?: string;
  uncertainty: MethodUncertainty;
  degreesOfFreedom?: MethodValue;
  sensitivity?: MethodValue;
  shared?: boolean;
  metadata?: SafeMetadata;
};

export type MethodQuantityRelationship = {
  kind: "correlation" | "covariance";
  between: [string, string];
  value: MethodValue;
};

type MethodMeasurementModelCommon = {
  key: string;
  label: string;
  scope?: FormulaScope;
  measurand: string;
  expression: string;
  quantities: MethodQuantity[];
  relationships?: MethodQuantityRelationship[];
  outputUnit?: string;
  reporting?: MeasurementModelReporting;
  metadata?: SafeMetadata;
};

export type MethodMeasurementModel =
  | (MethodMeasurementModelCommon & {
      coverageProbability: MethodValue;
      degreesOfFreedomRule?: DegreesOfFreedomRule;
      dominantContributionCoverage?: DominantContributionCoverage;
      coverageFactor?: never;
      coverageFactorProbability?: never;
    })
  | (MethodMeasurementModelCommon & {
      coverageFactor: MethodValue;
      coverageFactorProbability: MethodValue;
      coverageProbability?: never;
      degreesOfFreedomRule?: never;
      dominantContributionCoverage?: never;
    });

export type CurveFitSource =
  | { kind: "column"; columnKey: string }
  | { kind: "formula"; key: string }
  | { kind: "model"; key: string };

export type CurveFitUncertainty = "stated" | "residuals";

export type MethodCurveFit = {
  key: string;
  label: string;
  tableKey: string;
  x: CurveFitSource;
  y: CurveFitSource;
  uncertainty: CurveFitUncertainty;
  degree: number;
  intercept: boolean;
  center?: MethodValue;
  evaluateAt?: MethodValue[];
  coverageProbability: MethodValue;
  degreesOfFreedomRule: DegreesOfFreedomRule;
  sharedQuantities?: string[];
  xUnit?: string;
  outputUnit?: string;
  reporting?: { includeInCertificate: boolean };
  metadata?: SafeMetadata;
};

export type MethodAcceptanceCriterion = {
  key: string;
  label: string;
  expression: string;
  severity: "info" | "warning" | "blocking";
  message: string;
  metadata?: SafeMetadata;
};

export type ExpectedFigure = MethodValue | readonly MethodValue[];

export type MethodPreviewScenario = {
  key: string;
  label: string;
  inputs: Record<string, unknown>;
  calibrationPhases?: CalibrationPhaseSnapshot;
  expected?: {
    formulas?: Record<string, ExpectedFigure>;
    measurementModels?: Record<
      string,
      {
        estimate?: ExpectedFigure;
        standardUncertainty?: ExpectedFigure;
        expandedUncertainty?: ExpectedFigure;
        coverageFactor?: ExpectedFigure;
        effectiveDegreesOfFreedom?: ExpectedFigure;
      }
    >;
  };
  expectFailure?: boolean;
};

type MethodMetadata = SafeMetadata & {
  validationStatus?: "pending_revalidation" | "validated" | "not_validated";
};

export type MethodCoverage =
  | {
      kind: "probability";
      probability: string;
      degreesOfFreedomRule?: DegreesOfFreedomRule;
    }
  | { kind: "factor"; factor: string; probability: string };

export const COVERAGE_PROBABILITY_NAME = "coverage_probability";

export const COVERAGE_FACTOR_NAME = "coverage_factor";

export const NORMAL_COVERAGE_FACTOR_NAME = "normal_coverage_factor";

export type MethodDraft = {
  id: string;
  version: number;
  status: MethodDraftStatus;
  name: string;
  description?: string;
  assetTypeId?: string;
  discipline?: string;
  inputs: MethodInput[];
  formulas: MethodFormula[];
  coverage?: MethodCoverage;
  measurementModels: MethodMeasurementModel[];
  pooledRepeatabilities?: MethodPooledRepeatability[];
  curveFits?: MethodCurveFit[];
  acceptanceCriteria: MethodAcceptanceCriterion[];
  previewScenarios: MethodPreviewScenario[];
  metadata: MethodMetadata;
};

export type PlanReference =
  | { kind: "value"; name: string }
  | { kind: "count"; table: string; column: string }
  | { kind: "cell"; table: string; column: string }
  | { kind: "step"; name: string }
  | { kind: "rowStep"; table: string; name: string }
  | { kind: "model"; name: string };

export type PlanScope = { kind: "scalar" } | { kind: "row"; table: string };

export type PlanActivation = {
  phaseBlock: string;
  phase?: CalibrationPhase;
};

export type PlanOrigin =
  | { kind: "formula"; key: string }
  | { kind: "statistic"; input: string }
  | { kind: "aggregate"; owner: string }
  | { kind: "modelField"; model: string; field: string }
  | { kind: "criterion"; key: string; side: "left" | "right" };

export type PlanListItem =
  | { kind: "reference"; reference: PlanReference }
  | { kind: "series"; series: PlanSeries }
  | { kind: "literal"; value: DecimalText };

export type PlanFormulaStep = {
  kind: "formula";
  name: string;
  scope: PlanScope;
  formula: string;
  references: Record<string, PlanReference>;
  activation?: PlanActivation;
  origin: PlanOrigin;
};

export type PlanAggregateStep = {
  kind: "aggregate";
  name: string;
  scope: PlanScope;
  reduce: "mean" | "std" | "min" | "max" | "first" | "count";
  ddof: number;
  items: PlanListItem[];
  activation?: PlanActivation;
  origin: PlanOrigin;
};

export type PlanStep = PlanFormulaStep | PlanAggregateStep;

export type CriterionOperator = "<" | "<=" | ">" | ">=" | "==" | "!=";

export type PlanCriterion = {
  key: string;
  operator: CriterionOperator;
  left: string;
  right: string;
  stage: "formulas" | "afterModels";
  activation?: PlanActivation;
};

export type PlanModel = {
  key: string;
  activation?: PlanActivation;
};

export type PlanJointGroup = {
  key: string;
  scope: PlanScope;
  measurands: string[];
  evaluated: string[];
  symbols: Record<string, Record<string, string>>;
};

export type EvaluationPlan = {
  formulaSteps: PlanStep[];
  models: PlanModel[];
  jointGroups?: PlanJointGroup[];
  criterionSteps: PlanStep[];
  criteria: PlanCriterion[];
};

export type CompiledValue =
  | { kind: "decimal"; value: DecimalText }
  | { kind: "infinity" }
  | { kind: "reference"; reference: PlanReference };

export type CompiledBound =
  | { kind: "halfWidth"; halfWidth: CompiledValue }
  | { kind: "limits"; lower: CompiledValue; upper: CompiledValue };

export type PlanSeries =
  | { kind: "observations"; input: string }
  | { kind: "column"; table: string; column: string }
  | { kind: "rowSteps"; table: string; name: string }
  | { kind: "rowModels"; table: string; name: string };

export type CompiledTypeASpread = {
  kind: "standardDeviation" | "variance";
  value: CompiledValue;
};

export type CompiledUncertainty =
  | { kind: "standard"; standardUncertainty: CompiledValue }
  | { kind: "standard"; variance: CompiledValue }
  | {
      kind: "typeA";
      observations:
        | { kind: "series"; series: PlanSeries }
        | { kind: "values"; values: CompiledValue[] };
    }
  | {
      kind: "typeA";
      spread: CompiledTypeASpread;
      averagedReadings: CompiledValue;
      pooled?: string;
    }
  | {
      kind: "normal";
      expandedUncertainty: CompiledValue;
      coverageFactor: CompiledValue;
    }
  | { kind: "rectangular" | "triangular" | "uShaped"; bound: CompiledBound }
  | { kind: "custom"; divisor: CompiledValue; bound: CompiledBound }
  | { kind: "trapezoidal"; beta: CompiledValue; bound: CompiledBound }
  | {
      kind: "curvilinearTrapezoid";
      limitHalfWidth: CompiledValue;
      bound: CompiledBound;
    }
  | { kind: "measurementModel"; model: string };

export type CompiledQuantity = {
  symbol: string;
  label?: string;
  estimate?: CompiledValue;
  uncertainty: CompiledUncertainty;
  degreesOfFreedom?: CompiledValue;
  sensitivity?: CompiledValue;
  unit?: string;
  shared?: boolean;
};

export type CompiledRelationship = {
  kind: "correlation" | "covariance";
  between: [string, string];
  value: CompiledValue;
};

export type CompiledCoverage =
  | {
      kind: "probability";
      probability: DecimalText;
      degreesOfFreedomRule: DegreesOfFreedomRule;
      dominantContributionCoverage: DominantContributionCoverage;
    }
  | { kind: "factor"; factor: CompiledValue; probability: DecimalText };

export type NormalizedAcceptanceCriterion = MethodAcceptanceCriterion & {
  normalForm: string;
  variables: string[];
  criterionFingerprint: string;
};

export type CompiledFormulaDefinition = {
  key: string;
  label: string;
  expression: string;
  scope?: FormulaScope;
  normalForm: string;
  formulaFingerprint: string;
  variables: string[];
  outputUnit?: string;
  outputKind?: MethodFormula["outputKind"];
  reporting?: MethodFormula["reporting"];
  metadata?: SafeMetadata;
};

export type CompiledMeasurementModelDefinition = {
  key: string;
  label: string;
  measurand: string;
  scope?: FormulaScope;
  expression: string;
  normalForm: string;
  variables: string[];
  modelFingerprint: string;
  quantities: CompiledQuantity[];
  relationships: CompiledRelationship[];
  coverage: CompiledCoverage;
  outputUnit?: string;
  reporting?: MeasurementModelReporting;
  metadata?: SafeMetadata;
};

export type CompiledCurveFit = {
  key: string;
  label: string;
  tableKey: string;
  x: CurveFitSource;
  y: CurveFitSource;
  uncertainty: CurveFitUncertainty;
  degree: number;
  intercept: boolean;
  center: DecimalText;
  evaluateAt: DecimalText[];
  coverageProbability: DecimalText;
  degreesOfFreedomRule: DegreesOfFreedomRule;
  sharedQuantities: string[];
  xUnit?: string;
  outputUnit?: string;
  reporting?: { includeInCertificate: boolean };
  metadata?: SafeMetadata;
};

export type CompiledMethod = {
  methodId: string;
  methodVersion: number;
  status: "compiled";
  engine: MethodEngineIdentity;
  coreVersion: string;
  normalizedMethodJson: string;
  methodFingerprint: string;
  inputs: MethodInput[];
  formulas: CompiledFormulaDefinition[];
  measurementModels: CompiledMeasurementModelDefinition[];
  pooledRepeatabilities?: MethodPooledRepeatability[];
  curveFits?: CompiledCurveFit[];
  acceptanceCriteria: NormalizedAcceptanceCriterion[];
  coverage?: MethodCoverage;
  plan: EvaluationPlan;
  diagnostics: CompiledMethodDiagnostic[];
};

export type CompiledMethodDiagnostic = Pick<
  MethodDiagnostic,
  "code" | "severity" | "message" | "path" | "details"
>;

export type FormulaOutput = DecimalText | DecimalText[];

export type FormulaPreviewResult = {
  key: string;
  value: FormulaOutput;
  normalForm: string;
  formulaFingerprint: string;
};

export type DominantDistributionCoverage = {
  taken: DominantContributionCoverage;
  probability: DecimalText;
  quantity: string;
  distribution: DominantDistribution;
  share: DecimalText;
  ratio: DecimalText;
  coverageFactor: DecimalText;
  enlargedQuantities: string[];
  studentT: {
    coverageFactor: DecimalText;
    coverageDegreesOfFreedom: DegreesOfFreedomText;
    expandedUncertainty: DecimalText;
  };
};

export type MeasurementModelPreviewResult = {
  key: string;
  result: ModelResult | ModelResult[];
  stated?: StatedResult | StatedResult[];
  coverageFactorProbability?: DecimalText;
  degreesOfFreedomRule?: DegreesOfFreedomRule;
  dominantDistribution?:
    | DominantDistributionCoverage
    | (DominantDistributionCoverage | null)[];
};

export type JointModelResult = {
  group: string;
  row: number | null;
  models: string[];
  inputFingerprint: string;
  resultFingerprint: string;
  covariance: DecimalText[][];
  correlation: (DecimalText | null)[][];
};

export type CurveFitPoint = {
  row: number;
  x: DecimalText;
  y: DecimalText;
  standardUncertainty?: DecimalText;
  ownStandardUncertainty?: DecimalText;
  influences?: Record<string, DecimalText>;
  sharedVariance?: DecimalText;
  refitStandardUncertainty?: DecimalText;
};

export type CurveFitSharedQuantity = {
  symbol: string;
  degreesOfFreedom: DegreesOfFreedomText;
};

export type CurveFitRefit = {
  standardDeviation: DecimalText;
  firstChiSquared: DecimalText;
  chiSquared: DecimalText;
  firstInputFingerprint: string;
  firstResultFingerprint: string;
  studentFactor: DecimalText;
};

export type CurveFitParameterResult = {
  name: string;
  power: number;
  value: DecimalText;
  standardUncertainty: DecimalText;
};

export type CurveFitPredictionResult = {
  x: DecimalText;
  value: DecimalText;
  standardUncertainty: DecimalText;
  coverageFactor?: DecimalText;
  expandedUncertainty?: DecimalText;
  atPoint: boolean;
};

export type CurveFitResult = {
  key: string;
  inputFingerprint: string;
  resultFingerprint: string;
  points: CurveFitPoint[];
  parameters: CurveFitParameterResult[];
  covariance: DecimalText[][];
  correlation: (DecimalText | null)[][];
  degreesOfFreedom: DegreesOfFreedomText;
  residualDegreesOfFreedom: DecimalText;
  residualSumOfSquares: DecimalText;
  residualStandardDeviation?: DecimalText;
  rSquared?: DecimalText;
  consistent: boolean | null;
  refit?: CurveFitRefit;
  predictions: CurveFitPredictionResult[];
  range: { low: DecimalText; high: DecimalText };
  diagnostics: Diagnostic[];
  sharedQuantities?: CurveFitSharedQuantity[];
};

export type AcceptanceCriterionPreviewResult = {
  key: string;
  passed: boolean;
  severity: MethodAcceptanceCriterion["severity"];
  message: string;
  left: DecimalText;
  right: DecimalText;
};

export type EngineCallRecord =
  | {
      op: string;
      inputFingerprint: string;
      resultFingerprint: string;
    }
  | {
      op: string;
      refused: Pick<EngineFailure, "code" | "path" | "params">;
    };

export type MethodPreviewResult = {
  scenarioKey: string;
  passed: boolean;
  formulaResults: FormulaPreviewResult[];
  measurementModelResults: MeasurementModelPreviewResult[];
  jointResults?: JointModelResult[];
  fitResults?: CurveFitResult[];
  acceptanceCriteriaResults: AcceptanceCriterionPreviewResult[];
  diagnostics: MethodDiagnostic[];
  calls: EngineCallRecord[];
};

export type CompiledMethodExecutionInput = {
  inputs: Record<string, unknown>;
  calibrationPhases?: CalibrationPhaseSnapshot;
};

export type CompiledMethodExecutionResult = {
  ok: boolean;
  methodFingerprint: string;
  engine: MethodEngineIdentity;
  coverage?: MethodCoverage;
  calls: EngineCallRecord[];
  inputFingerprint: string;
  resultFingerprint: string;
  formulaResults: FormulaPreviewResult[];
  measurementModelResults: MeasurementModelPreviewResult[];
  jointResults?: JointModelResult[];
  fitResults?: CurveFitResult[];
  acceptanceCriteriaResults: AcceptanceCriterionPreviewResult[];
  diagnostics: MethodDiagnostic[];
  outputs: Record<string, FormulaOutput>;
};

export type CompileMethodOptions = {
  engine: MethodEngine;
  requirePublishable?: boolean;
  previewScenarios?: MethodPreviewScenario[];
  includePreviewScenariosInFingerprint?: boolean;
};

export type CompileMethodResult =
  | {
      ok: true;
      method: CompiledMethod;
      previewResults: MethodPreviewResult[];
      diagnostics: MethodDiagnostic[];
    }
  | {
      ok: false;
      diagnostics: MethodDiagnostic[];
      draft?: MethodDraft;
    };

export type RunMethodPreviewOptions = {
  engine: MethodEngine;
  calibrationPhases?: CalibrationPhaseSnapshot;
};

export type ExecuteCompiledMethodOptions = {
  engine: MethodEngine;
};
