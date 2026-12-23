import type { MethodValidationRecordMessages } from "./types.js";

export const en: MethodValidationRecordMessages = {
  title: "Method validation record",
  laboratory: "Laboratory",
  method: "Method",
  version: "Version",
  status: "Status",
  statuses: {
    DRAFT: "Draft",
    PENDING_APPROVAL: "Awaiting technical review",
    TECHNICAL_REVIEWED: "Technically reviewed",
    PUBLISHED: "Published",
    ARCHIVED: "Archived",
  },
  template: "Source template",
  templateAwaits:
    "The template is a draft written and reviewed by AI agents, with no review by a metrologist; it awaits the laboratory's own validation.",
  noTemplate: "None: a method written by the laboratory",
  accredited: "Within the accredited scope",
  scopeStatement: {
    inside: (at, lines) =>
      `Yes, at ${at}: scope lines in force that cover this method: ${lines}; the laboratory's validation of this version is recorded. It is a statement at that time; each calibration is checked point by point against the scope at issuance.`,
    lab_not_accredited: (at) =>
      `No, at ${at}: the laboratory had no accreditation in force. It is a statement at that time.`,
    not_validated: (at) =>
      `No, at ${at}: the laboratory's validation of this version is not recorded. It is a statement at that time.`,
    no_scope_line: (at) =>
      `No, at ${at}: no scope line in force covers this method. It is a statement at that time.`,
  },
  yes: "Yes",
  no: "No",
  basis: "Recorded evidence",
  bases: {
    publication: "Publication",
    technical_review: "Technical review",
  },
  identityTitle: "1. Software identity (ISO/IEC 17025 6.4.13 and 7.11.2)",
  applicationRelease: "Application release at publication",
  notRecorded: "not recorded",
  engine: "Calculation engine (version and contract)",
  moduleSha256: "SHA-256 of the engine module",
  methodFingerprint: "Method fingerprint",
  publicationFingerprint: "Publication fingerprint",
  verify:
    "To verify: compute the SHA-256 of packages/math-engine/wasm/calibra_math_engine.wasm at the application release above and compare it with the printed value, which the engine's validation dossier (validation/math-engine/v<version>) also records; the method fingerprint is the SHA-256 of the normalized definition stored with this version, and every calibration made with it records the same fingerprint.",
  procedureTitle: "2. Validation procedure used (ISO/IEC 17025 7.2.2.4 a)",
  procedure: [
    "The engine evaluated each preview scenario below in exact arithmetic: the GUM law of propagation of uncertainty (JCGM 100), the effective degrees of freedom by Welch–Satterthwaite and the coverage factor from Student's t distribution at the declared probability.",
    "For each result the engine checked whether the GUM second-order term (JCGM 100, Amendment 1) is significant and whether a rectangular, triangular or U-shaped contribution dominates the uncertainty; where one of these diagnostics puts the first-order interval in doubt, approval requires a Monte Carlo validation (JCGM 101, clause 8) that does not show the GUM interval shorter.",
    "The compiler checked the dimensions of every formula and model, the roles of the tables and columns, and that the method fills a certificate; publication refuses what fails.",
    "The engine has its own validation dossier; this record covers what the laboratory configured with it, and does not replace the comparison with a reference result that the laboratory records in section 8.",
  ],
  measuresTitle: "3. What the method measures (ISO/IEC 17025 7.2.2.4 b)",
  measurand: "Measurand",
  measurementFunction: "Measurement function",
  unit: "Unit",
  table: "Table",
  phase: "Phase",
  phases: { before: "before adjustment", after: "after adjustment" },
  coverage: "Coverage",
  coverageProbability: (probability) => `coverage probability ${probability}`,
  coverageFactor: (factor, probability) =>
    `fixed coverage factor k = ${factor}, declared for the probability ${probability}`,
  degreesOfFreedomRule: {
    truncated: "k taken at the truncated effective degrees of freedom",
    fractional: "k taken at the fractional effective degrees of freedom",
    none: "degrees-of-freedom rule not declared",
  },
  dominantContribution: {
    distribution_factor:
      "dominant non-normal contribution: factor of the dominant distribution with the other contributions",
    student_t: "dominant non-normal contribution: factor of the t distribution",
    none: "treatment of a dominant contribution not declared",
  },
  dominantTaken: (quantity, distribution, k) =>
    `Dominant contribution: ${quantity} (${distribution}); k = ${k}, from its distribution with the other contributions.`,
  enlargedQuantities: (quantities) =>
    `Contributions enlarged by their own t factor: ${quantities}.`,
  noCoverage: "not declared",
  quantities: "Input quantities",
  symbol: "Symbol",
  quantity: "Quantity",
  source: "Source",
  sources: {
    column: (table, column) => `column ${column} of table ${table}`,
    input: (key) => `field ${key}`,
    formula: (key) => `formula ${key}`,
    constant: (value) => `constant ${value}`,
    observations: "repeated observations",
  },
  evaluation: "Evaluation",
  evaluations: {
    standard: "Standard uncertainty",
    typeA: "Type A",
    normal: "Normal (U and k)",
    rectangular: "Rectangular",
    triangular: "Triangular",
    uShaped: "U-shaped",
    custom: "Declared divisor",
    typeAStated: "Type A, from the spread of one reading",
    typeAPooled: "Type A, pooled repeatability",
    trapezoidal: "Trapezoidal",
    curvilinearTrapezoid: "Curvilinear trapezoid (inexact limits)",
    influences: "Earlier result, by its influences",
    measurementModel: "Result of an earlier model",
  },
  parameters: {
    standardUncertainty: "u",
    expandedUncertainty: "U",
    coverageFactor: "k",
    halfWidth: "half-width",
    lower: "lower limit",
    upper: "upper limit",
    divisor: "divisor",
    observations: "observations",
    variance: "variance",
    standardDeviation: "s",
    averagedReadings: "readings averaged",
    beta: "β",
    limitHalfWidth: "uncertainty of each limit",
  },
  degreesOfFreedom: "Degrees of freedom",
  formulasTitle: "Worksheet formulas",
  key: "Key",
  expression: "Expression",
  decisionRuleTitle: "Decision rule (ISO/IEC 17025 7.8.6)",
  noDecisionRule:
    "The method declares no decision rule and no tolerance limits.",
  decisionRules: {
    simple_acceptance: "Simple acceptance",
    guarded_acceptance: "Guarded acceptance",
    guarded_rejection: "Guarded rejection",
    non_binary: "Non-binary statement",
  },
  specification: "Specification",
  guardBand: (multiplier) => `guard band w = ${multiplier} · U`,
  conformanceOnCertificate:
    "the certificate states each point's conformance probability",
  scenariosTitle:
    "4. Scenarios evaluated, results and budgets (ISO/IEC 17025 7.2.2.4 c and d)",
  digitsNote:
    "The numbers are the engine's, to six significant digits; the stored evidence keeps every digit.",
  inputs: "Scenario inputs",
  name: "Name",
  value: "Value",
  point: (row) => `point ${row}`,
  result: "Result",
  combinedUncertainty: "u_c",
  effectiveDegreesOfFreedom: "ν_eff",
  coverageFactorTaken: "k (degrees of freedom it was taken at)",
  expandedUncertainty: "U",
  budget: "Uncertainty budget",
  estimate: "Estimate",
  standardUncertainty: "u(xᵢ)",
  sensitivity: "cᵢ",
  share: "Share of u_c²",
  diagnostics: "Diagnostics",
  noDiagnostics: "No diagnostic.",
  diagnosticActions: {
    monte_carlo:
      "puts the first-order interval in doubt: validated by Monte Carlo (section 5)",
    shown_at_review:
      "shown at the technical review; the product asks for no other action",
  },
  diagnosticNames: {
    DIAG_ZERO_COMBINED_UNCERTAINTY: "Zero combined uncertainty",
    DIAG_EFFECTIVE_DEGREES_OF_FREEDOM_BELOW_ONE:
      "Effective degrees of freedom below one",
    DIAG_EXPLICIT_SENSITIVITY:
      "A stated sensitivity coefficient replaced the computed one",
    DIAG_NON_SMOOTH_MODEL:
      "The model uses a function without a derivative; the quantities in it take their stated sensitivity",
    DIAG_COVARIANCE_TERMS_INCLUDED:
      "Declared correlations or covariances entered the combined uncertainty",
    DIAG_DEGREES_OF_FREEDOM_CORRELATED:
      "With correlated inputs, the effective degrees of freedom are those of the generalization for correlated inputs",
    DIAG_COVERAGE_FACTOR_FIXED:
      "The coverage factor is the one the model fixes",
    DIAG_TYPE_A_ESTIMATE_GIVEN:
      "A Type A quantity has an estimate of its own, not the mean of its readings",
    DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION: "Dominant non-normal contribution",
    DIAG_SECOND_ORDER_SIGNIFICANT: "Significant second-order term",
    DIAG_SECOND_ORDER_NEAR_DOMAIN_EDGE:
      "The model stops being defined within one standard uncertainty of an estimate",
    DIAG_SECOND_ORDER_CORRELATED_INPUTS:
      "With declared correlations, the second-order assessment took the related quantities as jointly normal",
    DIAG_SECOND_ORDER_KURTOSIS_ASSUMED:
      "The second-order assessment took the normal kurtosis for some inputs",
    DIAG_SECOND_ORDER_UNAVAILABLE:
      "The second-order assessment could not be made",
    DIAG_SECOND_ORDER_QUANTITIES_LEFT_OUT:
      "Some quantities were left out of the second-order assessment",
    DIAG_SECOND_ORDER_VARIANCE_NEGATIVE: "Negative second-order variance",
    DIAG_SECOND_ORDER_RATIO_UNDEFINED:
      "With a zero combined uncertainty, the second-order ratio does not exist",
    DIAG_MONTE_CARLO_NOT_VALIDATED:
      "The Monte Carlo run did not validate the interval",
    DIAG_MONTE_CARLO_VALIDATION_INCONCLUSIVE:
      "The Monte Carlo run could not decide the validation",
    DIAG_MONTE_CARLO_NOT_STABILIZED:
      "The adaptive Monte Carlo run did not stabilize",
    DIAG_MONTE_CARLO_MOMENTS_UNDEFINED:
      "Some moments of the Monte Carlo output do not exist (an input with few degrees of freedom)",
    DIAG_MONTE_CARLO_UNDEFINED_DRAWS:
      "The model was undefined in some Monte Carlo trials",
    DIAG_MONTE_CARLO_NORMAL_MARGINALS:
      "The Monte Carlo run drew the correlated quantities from a normal distribution, not their declared one",
    DIAG_FIT_SHARED_DEGREES_OF_FREEDOM:
      "The uncertainties of the fit's observations share one residual standard deviation",
    DIAG_FIT_QUANTITIES_OMITTED:
      "The fit has too many points to state its observations and parameters as quantities",
    DIAG_MONTE_CARLO_UNAVAILABLE: "No Monte Carlo run could be reported",
  },
  formulaResults: "Formula results",
  monteCarloTitle: "5. Monte Carlo validation (JCGM 101, clause 8)",
  noMonteCarlo:
    "There was no Monte Carlo validation: no diagnostic put the first-order interval in doubt, or it was not run.",
  linkedMonteCarlo: (models) =>
    `${models} read the results of other models of the method and are evaluated with them in one joint request, which also states the covariance of the results (recorded with each execution). The Monte Carlo run of such a model samples its composed model alone, the formula with the models it reads written out: a model with one output, as JCGM 101 treats it. A joint run over several measurands (JCGM 102, clause 7) is not made: each quantity draws the same numbers in every model that has it, so it would give each result the same run and add only their sample covariance.`,
  monteCarloRanBy: (verdict, by, at) =>
    `Outcome: ${verdict}. Run by ${by} on ${at}.`,
  verdicts: {
    validated: "validated",
    conservative: "conservative (the GUM interval is the wider one)",
    optimistic: "optimistic (the GUM interval is shorter)",
    optimisticTypeA:
      "optimistic only through the t distribution of a Type A evaluation",
    inconclusive: "inconclusive",
    notComparable: "no comparison possible",
    incomplete: "incomplete",
    unavailable: "unavailable",
    refused: "refused by the engine",
  },
  scenario: "Scenario",
  model: "Model",
  outcome: "Outcome",
  gumInterval: "Interval y ± U",
  monteCarloInterval: "Monte Carlo interval",
  trials: "Trials",
  trialCap: (cap) => `at most ${cap}`,
  fitsHeading: "Fitted curves",
  fitParameter: "Parameter",
  fitStandardUncertainty: "Standard uncertainty",
  fitPoints: (count, low, high) => `${count} points, x from ${low} to ${high}.`,
  fitStatedTest: (chi, nu) =>
    `The points are weighted by their models' u_c. Chi-squared test of the stated uncertainties (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${chi} against ν = ${nu}, passed.`,
  fitRefitted: (firstChi, nu, s, chi) =>
    `The points are weighted by their models' u_c. Chi-squared test of the stated uncertainties (EURAMET cg-18 v4.0 C2.2-2a): χ²obs = ${firstChi} against ν = ${nu}, not met: the points scatter about the curve more than their uncertainties explain. The standard deviation of the fit from the residuals, s = ${s}, was combined in quadrature with each point's u_c and the curve fitted again with these weights (C2.2-18b, C2.2-18c): χ²obs = ${chi}, which meets the test. In the curve's expanded uncertainty the part that comes from s counts with the t factor of ${nu} degrees of freedom.`,
  fitResiduals: (s, nu) =>
    `Equal weights; the uncertainty is estimated from the residuals: s = ${s}, with ${nu} degrees of freedom (GUM H.3).`,
  fitShared: (share) =>
    `Up to ${share} % of a point's variance comes from influences the points share; the generalised least-squares fit takes them as fully correlated between the points (EURAMET cg-18 v4.0 C2.2-3b), and each point weighs by the part that is its own.`,
  toleranceHeading: "Tolerance δ",
  endpointsHeading: "Endpoints of y ± U",
  deltaBasis: {
    gum: "from u_c of the GUM result",
    secondOrder: "from u of the second-order assessment",
    monteCarlo: "from u(y) of the run (u_c is zero)",
  },
  endpointText: (end, direction, difference, state) =>
    `${end === "low" ? "Lower" : "Upper"}: ${
      direction === "equal"
        ? "equal"
        : `${direction === "wider" ? "wider" : "shorter"} by ${difference}`
    }, ${
      state === "within"
        ? "within δ"
        : state === "beyond"
          ? "beyond δ"
          : "not decided by the draws"
    }`,
  typeAQuantity: (symbol, readings, degreesOfFreedom, series) =>
    series === "observations"
      ? `${symbol} (${readings} readings, ${degreesOfFreedom} degrees of freedom)`
      : readings === "1"
        ? `${symbol} (the standard deviation of one reading, with ${degreesOfFreedom} degrees of freedom)`
        : `${symbol} (a standard deviation with ${degreesOfFreedom} degrees of freedom, averaged over ${readings} readings)`,
  typeAExplained: (point, quantities, asNormal) =>
    `${point}: y ± U falls short of the Monte Carlo interval only through the Type A evaluation of ${quantities}. With the same standard uncertainty stated as a normal input, the run gives: ${asNormal}.`,
  typeAReading:
    "For a Type A evaluation from a few readings, JCGM 101:2008 (6.4.9) assigns a scaled and shifted t distribution with n − 1 degrees of freedom: its 95 % interval is far wider than that of a normal distribution of standard deviation s/√n, and its variance, (n − 1)/(n − 3)·s²/n, does not exist for three readings or fewer. The GUM (4.2.3, G.4), EA-4/02 M:2022 and NIT-DICLA-021, the rules accreditation assesses against, take u = s/√n and carry the few readings through the effective degrees of freedom and the coverage factor. The two documents differ here by design, and the certificate follows the GUM. More readings, or a pooled repeatability from the laboratory's own history with more degrees of freedom (GUM 4.2.4; EA-4/02 M:2022 3.2.2 b), narrow the difference.",
  typeAConfirmed: (by, at) =>
    `${by} confirmed this difference at approval, on ${at}.`,
  typeAUnconfirmed:
    "No approver has confirmed this difference yet; approval asks for it.",
  optimisticConfirmed: (by, at) =>
    `${by} confirmed, at approval on ${at}, that they read this optimistic result, which the method's diagnostics did not require.`,
  optimisticUnconfirmed:
    "No approver has confirmed this optimistic result yet; approval asks for it, although the method's diagnostics did not require the validation.",
  changesTitle:
    "6. What changed since the previous version (ISO/IEC 17025 7.2.2.2 and 7.11.2)",
  firstVersion: "This is the first version of the method.",
  parentUnavailable: (version) =>
    `The previous version (${version}) has no definition that can be evaluated.`,
  comparedWith: (version) =>
    `This version's scenarios were also evaluated on version ${version}, with the same engine; only the numbers that changed are listed.`,
  sameDefinition: "The normalized definition did not change.",
  noChange: "No result changed.",
  before: "Previous version",
  after: "This version",
  changedQuantities: {
    value: "value",
    u_c: "u_c",
    nu_eff: "ν_eff",
    k: "k",
    U: "U",
  },
  unevaluated: (scenario, reason) =>
    `Scenario ${scenario} could not be evaluated on the previous version: ${reason}`,
  transitionsTitle: "7. People and dates",
  action: "Action",
  person: "Person",
  date: "Date",
  actions: {
    create: "Creation",
    new_version: "New version",
    update: "Change",
    request_approval: "Approval requested",
    technical_review: "Technical review",
    quality_approve: "Quality approval",
    publish: "Publication",
    return_to_draft: "Returned to draft",
    archive: "Archived",
    monte_carlo_validation: "Monte Carlo validation",
    laboratory_validation: "Laboratory validation",
  },
  laboratoryTitle:
    "8. Validation by the laboratory and statement of fitness (ISO/IEC 17025 7.2.2.4 b, d and e)",
  laboratoryMissing:
    "The laboratory has not recorded its validation of this version: the intended use, the requirements, the comparison with a reference result it chose and the statement of fitness. Until it does, this record does not state the method fit for use.",
  intendedUse: "Intended use",
  requirements: "Requirements",
  reference: "Reference result and its source",
  comparisons: "Comparison with the reference",
  referenceValue: "Reference",
  difference: "Difference",
  normalizedError: "Eₙ",
  agrees: "|Eₙ| ≤ 1",
  statement: "Statement of fitness",
  recordedBy: (by, at) => `Recorded by ${by} on ${at}.`,
  footer: (version) =>
    `Generated from the stored evidence of version ${version}; generated again, it gives the same document.`,
};
