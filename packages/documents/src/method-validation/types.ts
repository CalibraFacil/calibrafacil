import type { RecordDiagnosticCode } from "./record-diagnostic-codes.js";
export type RecordPhase = "before" | "after";

export type RecordQuantitySource =
  | { kind: "column"; table: string; column: string }
  | { kind: "input"; key: string }
  | { kind: "formula"; key: string }
  | { kind: "constant"; value: string }
  | { kind: "observations" };

export type RecordEvaluationParameter =
  | "standardUncertainty"
  | "expandedUncertainty"
  | "coverageFactor"
  | "halfWidth"
  | "lower"
  | "upper"
  | "divisor"
  | "observations"
  | "variance"
  | "standardDeviation"
  | "averagedReadings"
  | "beta"
  | "limitHalfWidth";

export type RecordEvaluationKind =
  | "standard"
  | "typeA"
  | "typeAStated"
  | "typeAPooled"
  | "normal"
  | "rectangular"
  | "triangular"
  | "uShaped"
  | "trapezoidal"
  | "curvilinearTrapezoid"
  | "custom"
  | "influences"
  | "measurementModel";

export type RecordQuantity = {
  symbol: string;
  label: string | null;
  unit: string | null;
  source: RecordQuantitySource | null;
  evaluation: RecordEvaluationKind;
  parameters: { name: RecordEvaluationParameter; value: string }[];
  pooled: { label: string; basis: string } | null;
  linkedModel: string | null;
  degreesOfFreedom: string | null;
};

export type RecordCoverage =
  | {
      kind: "probability";
      probability: string;
      degreesOfFreedomRule: "truncated" | "fractional" | null;
      dominantContributionCoverage: "distribution_factor" | "student_t" | null;
    }
  | { kind: "factor"; factor: string; probability: string };

export type RecordModel = {
  key: string;
  label: string;
  measurand: string;
  expression: string;
  unit: string | null;
  table: string | null;
  phase: RecordPhase | null;
  coverage: RecordCoverage | null;
  quantities: RecordQuantity[];
};

export type RecordFormula = {
  key: string;
  label: string | null;
  expression: string;
  unit: string | null;
};

export type RecordDecisionRule = {
  kind: string;
  specification: string;
  guardBandMultiplier: string | null;
  guardBandBasis: string | null;
  conformanceProbabilityOnCertificate: boolean;
};

export type RecordBudgetLine = {
  symbol: string;
  label: string | null;
  evaluation: RecordEvaluationKind | null;
  estimate: string;
  standardUncertainty: string;
  sensitivity: string;
  share: string;
  degreesOfFreedom: string;
};

export type RecordDiagnosticAction = "monte_carlo" | "shown_at_review";

export type RecordDiagnostic = {
  code: RecordDiagnosticCode;
  action: RecordDiagnosticAction;
};

export type RecordDominantContribution = {
  quantity: string;
  distribution: "rectangular" | "triangular" | "uShaped";
  enlargedQuantities: string[];
};

export type RecordResult = {
  modelKey: string;
  modelLabel: string;
  row: number | null;
  unit: string | null;
  value: string;
  combinedStandardUncertainty: string;
  effectiveDegreesOfFreedom: string;
  coverageFactor: string;
  coverageDegreesOfFreedom: string | null;
  expandedUncertainty: string;
  dominant: RecordDominantContribution | null;
  budget: RecordBudgetLine[];
  diagnostics: RecordDiagnostic[];
};

export type RecordFormulaResult = {
  key: string;
  label: string | null;
  values: string[];
};

export type RecordFit = {
  title: string;
  equation: string;
  uncertainty: "stated" | "residuals";
  points: number;
  low: string | null;
  high: string | null;
  xUnit: string | null;
  unit: string | null;
  parameters: { symbol: string; value: string; standardUncertainty: string }[];
  chiSquared: string | null;
  degreesOfFreedom: string | null;
  residualStandardDeviation: string | null;
  refit: { standardDeviation: string; firstChiSquared: string } | null;
  largestSharedShare: string | null;
  resultFingerprint: string | null;
};

export type RecordScenario = {
  key: string;
  label: string;
  inputs: { name: string; value: string }[];
  results: RecordResult[];
  formulaResults: RecordFormulaResult[];
  fits: RecordFit[];
};

export type RecordMonteCarloEndpoint = {
  direction: "wider" | "shorter" | "equal";
  difference: string;
  state: "within" | "undecided" | "beyond";
};

export type RecordTypeAQuantity = {
  symbol: string;
  readings: string;
  degreesOfFreedom: string;
  series: "observations" | "stated";
};

export type RecordMonteCarloRun = {
  scenarioLabel: string;
  modelLabel: string;
  row: number | null;
  unit: string | null;
  outcome: string;
  gumLow: string | null;
  gumHigh: string | null;
  monteCarloLow: string | null;
  monteCarloHigh: string | null;
  trials: string | null;
  trialCap: string | null;
  delta: string | null;
  deltaBasis: "gum" | "secondOrder" | "monteCarlo" | null;
  low: RecordMonteCarloEndpoint | null;
  high: RecordMonteCarloEndpoint | null;
  typeA: {
    quantities: RecordTypeAQuantity[];
    asNormal: string;
  } | null;
};

export type RecordMonteCarlo = {
  verdict: string;
  ranBy: string;
  ranAt: string;
  runs: RecordMonteCarloRun[];
  confirmation: {
    finding: "optimistic" | "optimisticTypeA";
    by: string;
    at: string;
  } | null;
};

export type RecordTransition = {
  action: string;
  by: string;
  at: string;
};

export type RecordChange = {
  scenarioLabel: string;
  modelLabel: string;
  row: number | null;
  quantity: "value" | "u_c" | "nu_eff" | "k" | "U";
  before: string;
  after: string;
};

export type RecordVersionChanges =
  | { kind: "first" }
  | { kind: "parent_unavailable"; previousVersion: number | null }
  | {
      kind: "compared";
      previousVersion: number;
      previousFingerprint: string | null;
      sameDefinition: boolean;
      changes: RecordChange[];
      unevaluated: { scenarioLabel: string; reason: string }[];
    };

export type RecordComparison = {
  scenarioLabel: string;
  resultLabel: string;
  row: number | null;
  unit: string | null;
  value: string | null;
  expandedUncertainty: string | null;
  referenceValue: string;
  referenceExpandedUncertainty: string | null;
  difference: string | null;
  normalizedError: string | null;
  agrees: boolean | null;
};

export type RecordLaboratoryValidation = {
  intendedUse: string;
  requirements: string;
  reference: string;
  comparisons: RecordComparison[];
  statement: string;
  recordedBy: string;
  recordedAt: string;
};

export type RecordScopeReason =
  | "inside"
  | "lab_not_accredited"
  | "not_validated"
  | "no_scope_line";

export type MethodValidationRecordData = {
  lab: { name: string };
  timeZone: string;
  method: {
    name: string;
    version: number;
    status: string;
    templateName: string | null;
    templateVersion: number | null;
    templateAwaitsValidation: boolean;
    scope: {
      at: string;
      inside: boolean;
      reason: RecordScopeReason;
      lines: number;
    };
  };
  evidence: { kind: "publication" | "technical_review"; compiledAt: string };
  identity: {
    applicationRelease: string | null;
    engineVersion: string;
    contractVersion: string;
    moduleSha256: string;
    methodFingerprint: string;
    publicationFingerprint: string | null;
  };
  coverage: RecordCoverage | null;
  decisionRule: RecordDecisionRule | null;
  models: RecordModel[];
  formulas: RecordFormula[];
  scenarios: RecordScenario[];
  monteCarlo: RecordMonteCarlo | null;
  linkedModels: string[];
  transitions: RecordTransition[];
  changes: RecordVersionChanges;
  laboratoryValidation: RecordLaboratoryValidation | null;
};
