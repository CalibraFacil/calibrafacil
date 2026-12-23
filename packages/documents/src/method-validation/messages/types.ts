import type { RecordDiagnosticCode } from "../record-diagnostic-codes.js";
import type {
  RecordDiagnosticAction,
  RecordEvaluationKind,
  RecordEvaluationParameter,
  RecordPhase,
  RecordScopeReason,
} from "../types.js";

export type MethodValidationRecordMessages = {
  title: string;
  laboratory: string;
  method: string;
  version: string;
  status: string;
  statuses: Record<string, string>;
  template: string;
  templateAwaits: string;
  noTemplate: string;
  accredited: string;
  scopeStatement: Record<
    RecordScopeReason,
    (at: string, lines: string) => string
  >;
  yes: string;
  no: string;
  basis: string;
  bases: { publication: string; technical_review: string };
  identityTitle: string;
  applicationRelease: string;
  notRecorded: string;
  engine: string;
  moduleSha256: string;
  methodFingerprint: string;
  publicationFingerprint: string;
  verify: string;
  procedureTitle: string;
  procedure: readonly string[];
  measuresTitle: string;
  measurand: string;
  measurementFunction: string;
  unit: string;
  table: string;
  phase: string;
  phases: Record<RecordPhase, string>;
  coverage: string;
  coverageProbability: (probability: string) => string;
  coverageFactor: (factor: string, probability: string) => string;
  degreesOfFreedomRule: { truncated: string; fractional: string; none: string };
  dominantContribution: {
    distribution_factor: string;
    student_t: string;
    none: string;
  };
  dominantTaken: (quantity: string, distribution: string, k: string) => string;
  enlargedQuantities: (quantities: string) => string;
  noCoverage: string;
  quantities: string;
  symbol: string;
  quantity: string;
  source: string;
  sources: {
    column: (table: string, column: string) => string;
    input: (key: string) => string;
    formula: (key: string) => string;
    constant: (value: string) => string;
    observations: string;
  };
  evaluation: string;
  evaluations: Record<RecordEvaluationKind, string>;
  parameters: Record<RecordEvaluationParameter, string>;
  degreesOfFreedom: string;
  formulasTitle: string;
  key: string;
  expression: string;
  decisionRuleTitle: string;
  noDecisionRule: string;
  decisionRules: Record<string, string>;
  specification: string;
  guardBand: (multiplier: string) => string;
  conformanceOnCertificate: string;
  scenariosTitle: string;
  digitsNote: string;
  inputs: string;
  name: string;
  value: string;
  point: (row: number) => string;
  result: string;
  combinedUncertainty: string;
  effectiveDegreesOfFreedom: string;
  coverageFactorTaken: string;
  expandedUncertainty: string;
  budget: string;
  estimate: string;
  standardUncertainty: string;
  sensitivity: string;
  share: string;
  diagnostics: string;
  noDiagnostics: string;
  diagnosticActions: Record<RecordDiagnosticAction, string>;
  diagnosticNames: Record<RecordDiagnosticCode, string>;
  formulaResults: string;
  monteCarloTitle: string;
  noMonteCarlo: string;
  linkedMonteCarlo: (models: string) => string;
  monteCarloRanBy: (verdict: string, by: string, at: string) => string;
  verdicts: Record<string, string>;
  scenario: string;
  model: string;
  outcome: string;
  gumInterval: string;
  monteCarloInterval: string;
  trials: string;
  trialCap: (cap: string) => string;
  fitsHeading: string;
  fitParameter: string;
  fitStandardUncertainty: string;
  fitPoints: (count: string, low: string, high: string) => string;
  fitStatedTest: (chi: string, nu: string) => string;
  fitRefitted: (firstChi: string, nu: string, s: string, chi: string) => string;
  fitResiduals: (s: string, nu: string) => string;
  fitShared: (share: string) => string;
  toleranceHeading: string;
  endpointsHeading: string;
  deltaBasis: Record<"gum" | "secondOrder" | "monteCarlo", string>;
  endpointText: (
    end: "low" | "high",
    direction: "wider" | "shorter" | "equal",
    difference: string,
    state: "within" | "undecided" | "beyond",
  ) => string;
  typeAQuantity: (
    symbol: string,
    readings: string,
    degreesOfFreedom: string,
    series: "observations" | "stated",
  ) => string;
  typeAExplained: (
    point: string,
    quantities: string,
    asNormal: string,
  ) => string;
  typeAReading: string;
  typeAConfirmed: (by: string, at: string) => string;
  typeAUnconfirmed: string;
  optimisticConfirmed: (by: string, at: string) => string;
  optimisticUnconfirmed: string;
  changesTitle: string;
  firstVersion: string;
  parentUnavailable: (version: string) => string;
  comparedWith: (version: string) => string;
  sameDefinition: string;
  noChange: string;
  before: string;
  after: string;
  changedQuantities: Record<"value" | "u_c" | "nu_eff" | "k" | "U", string>;
  unevaluated: (scenario: string, reason: string) => string;
  transitionsTitle: string;
  action: string;
  person: string;
  date: string;
  actions: Record<string, string>;
  laboratoryTitle: string;
  laboratoryMissing: string;
  intendedUse: string;
  requirements: string;
  reference: string;
  comparisons: string;
  referenceValue: string;
  difference: string;
  normalizedError: string;
  agrees: string;
  statement: string;
  recordedBy: (by: string, at: string) => string;
  footer: (version: string) => string;
};
