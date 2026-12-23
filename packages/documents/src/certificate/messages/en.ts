import type { CertificateMessages } from "./pt-BR.js";

export const en: CertificateMessages = {
  documentTitle: "Calibration Certificate",
  htmlTitle: "Calibration Certificate {number}",
  endOfCertificate: "End of certificate",
  runningHeaderAccredited:
    "Calibration laboratory accredited by Cgcre according to ABNT NBR ISO/IEC 17025, under number {number}",
  runningHeaderAccreditedBody:
    "Calibration laboratory accredited according to {standard} by the accreditation body {body}, under number {number}",
  runningHeaderAccreditedUnnamedBody:
    "Calibration laboratory accredited according to {standard}, under number {number}",
  runningFooterPage: "Page {page} of {pages}",

  sectionCustomer: "Customer",
  fieldCustomerName: "Legal name",
  fieldTaxId: "Tax ID",
  fieldAddress: "Address",

  sectionItem: "Calibrated item",
  fieldDescription: "Description",
  fieldManufacturer: "Manufacturer",
  fieldModel: "Model",
  fieldSerialNumber: "Serial number",
  fieldTag: "Identification",
  fieldCapacity: "Capacity",
  fieldDivision: "Scale interval",
  fieldInmetroRegistration: "Inmetro registration",
  fieldConditionOnReceipt: "Condition on receipt",
  fieldAccessories: "Accessories",

  sectionDatesAndPlace: "Dates and location",
  fieldReceivedAt: "Received",
  fieldPerformedAt: "Calibrated",
  fieldIssuedAt: "Issued",
  fieldCalibratingBody: "Calibrating laboratory",
  fieldCalibratingBodyTaxId: "Laboratory CNPJ",
  fieldCalibratingBodyIdentifier: "Laboratory {label}",
  fieldCalibratingBodyAddress: "Laboratory address",
  fieldLocation: "Location",
  placeAndDate: "{place}, {date}",

  sectionMethod: "Method",
  fieldMethod: "Method",
  fieldProcedure: "Procedure",
  fieldVersion: "Version",
  fieldReferences: "References",

  sectionEnvironment: "Environmental conditions",
  fieldTemperature: "Temperature",
  fieldHumidity: "Relative humidity",
  fieldPressure: "Pressure",
  environmentOutOfLimits: "Conditions outside the limits — justification",

  sectionStandards: "Measurement standards and traceability",
  columnStandard: "Standard",
  columnStandardCertificate: "Certificate",
  columnTraceability: "Traceability",
  columnValidUntil: "Valid until",
  traceabilityVerified:
    "The measurements are metrologically traceable to the International System of Units (SI) through the measurement standards listed in this certificate, calibrated by accredited laboratories: {laboratories}.",
  traceabilityProvider: "{name} (accreditation {number})",

  verificationLabel: "Authenticity verification",
  verificationHint:
    "Check the validity and the content of this certificate, and compare the file received with the one issued by the laboratory, at:",

  resultsTableBefore: "Results before adjustment",
  resultsTableAfter: "Results after adjustment",
  resultsTableSingle: "Calibration results",
  columnPoint: "Point",
  columnReferenceValue: "Conventional value",
  columnIndication: "Indication",
  columnError: "Error",
  columnMeasuredValue: "Measured value",
  pointFallback: "Point {n}",

  sectionRepeatability: "Repeatability",
  columnCondition: "Condition",
  columnReadingPrefix: "Reading ",
  columnRepeatability: "Repeatability",
  conditionFallback: "Condition {n}",
  sectionEccentricity: "Eccentricity",
  columnPosition: "Position",
  columnBeforeAdjustment: "Before adjustment",
  columnAfterAdjustment: "After adjustment",
  maxEccentricityPrefix: "Largest eccentricity deviation: ",
  columnEccentricityDifference: "Difference from the centre (ΔI_ecc)",
  columnFitParameter: "Parameter",
  columnFitValue: "Value",
  columnFitStandardUncertainty: "Standard uncertainty",
  columnFitApproximated: "Approximated value",
  curveFitStated:
    "The approximation {equation}, fitted by least squares to the {count} calibration points, weighted by their standard uncertainties, holds for {x} from {low} to {high}.",
  curveFitResiduals:
    "The approximation {equation}, fitted by least squares to the {count} calibration points, with the uncertainty estimated from the scatter of the points about the curve ({dof} degrees of freedom), holds for {x} from {low} to {high}.",
  curveFitCoverage:
    "The expanded uncertainty of the approximated value at each point is U = k·u, with k = {k}, for a coverage probability of approximately {percent} %; it does not include the uncertainty of the reading at which the approximation is used.",
  curveFitShared:
    "The calibration points share {quantities}, which account for up to {share} % of a point's variance; the fit takes that part as fully correlated between the points, and the uncertainties of the approximation include it in full.",
  curveFitScatter:
    "The points scatter about the approximation more than their standard uncertainties explain; the standard deviation of that scatter, s = {s}, was therefore combined in quadrature with the standard uncertainty of each point, and the approximation was fitted again with the resulting uncertainties. In the expanded uncertainty, the part that comes from that scatter counts with the t-distribution factor for {dof} degrees of freedom.",
  eccentricityDiagramLabel: "Indicator position",
  positionFallback: "Position {n}",

  sectionUncertainty: "Measurement uncertainty",
  coverageProbabilityApproximate:
    "a coverage probability of approximately {percent} %",
  coverageProbabilityPerPoint:
    "a coverage probability recorded for each point in the calculation",
  coveragePerPointStudent:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k, stated for each point in the results table, which for a t-distribution with the effective degrees of freedom ν(eff) stated in the results table corresponds to {probability}.",
  coveragePerPointNormal:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k, stated for each point in the results table, which for a normal distribution corresponds to {probability}.",
  coverageInfiniteDof:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k}, which for a normal distribution, with ν(eff) = ∞ effective degrees of freedom, corresponds to {probability}.",
  coverageStudentDof:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k}, which for a t-distribution with ν(eff) = {dof} effective degrees of freedom corresponds to {probability}.",
  coverageStudentDofAbove:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k}, which for a t-distribution with more than {cap} effective degrees of freedom (ν(eff) > {cap}) corresponds to {probability}.",
  coverageStudentPerPointDof:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k}, which for a t-distribution with the effective degrees of freedom ν(eff) stated for each point in the results table corresponds to {probability}.",
  coverageFactorStated:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k} such that the coverage probability corresponds to approximately {percent} %.",
  coverageFactorPerPoint:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k, stated for each point in the results table, such that the coverage probability corresponds to approximately {percent} %.",
  coverageDominantDistribution:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k = {k}, which has been derived from the {distribution} distribution of the contribution that dominates the combined uncertainty, together with the other contributions, for {probability}.",
  coverageDominantPerPoint:
    "The reported expanded measurement uncertainty is stated as the standard measurement uncertainty multiplied by the coverage factor k, stated for each point in the results table, which, at the points where a rectangular, triangular or U-shaped contribution dominates the combined uncertainty, has been derived from that contribution's distribution together with the other contributions and, at the other points, from a t-distribution with the effective degrees of freedom ν(eff) stated in the results table, for {probability}.",
  coverageDominantKeptStudent:
    "Where a contribution with a {distribution} distribution dominates the combined uncertainty, the t-distribution factor is larger than that distribution's, and the coverage probability of the interval is higher than approximately {percent} %.",
  distributionRectangular: "rectangular",
  distributionTriangular: "triangular",
  distributionUShaped: "U-shaped",
  coverageEvaluationGuide:
    "The standard measurement uncertainty was determined in accordance with publication EA-4/02.",
  coverageStatementForTable: "{table}: {statement}",

  sectionMethodDeviations: "Deviations from the method",
  sectionConformity: "Statement of conformity",
  fieldConformityVerdict: "Result",
  fieldConformityAppliesTo: "Applies to",
  fieldConformitySpecification: "Specification",
  fieldConformityDecisionRule: "Decision rule",
  fieldConformanceProbability: "Conformance probability",
  conformityVerdictAll: "Conforming at every point",
  conformityOutcomePass: "Conforming",
  conformityOutcomeConditionalPass: "Conditionally conforming",
  conformityOutcomeConditionalFail: "Conditionally non-conforming",
  conformityOutcomeFail: "Non-conforming",
  conformityOutcomeUndetermined: "Not determined",
  conformityOutcomeAt: "{outcome} at {points}",
  conformityListSeparator: "; ",
  conformityAppliesTo: "{result} ({table}), at the points {points}",
  conformityRuleSimple:
    "Simple acceptance (ILAC-G8:09/2019, 4.2.1; JCGM 106:2012, 8.2): a result conforms when the measured value lies in the tolerance interval, its limits included.",
  conformityRuleGuardedAcceptance:
    "Guarded acceptance with a guard band w = {multiplier} × U (ILAC-G8:09/2019, 4.2.2; JCGM 106:2012, 8.3.2): a result conforms when the measured value lies in the tolerance interval and at least w from each limit.",
  conformityRuleGuardedRejection:
    "Guarded rejection with a guard band w = {multiplier} × U (JCGM 106:2012, 8.3.3): a result does not conform when the measured value lies outside the tolerance interval by more than w.",
  conformityRuleNonBinary:
    "Non-binary rule with a guard band w = {multiplier} × U (ILAC-G8:09/2019, 4.2.3): conforming when the measured value lies in the tolerance interval and at least w from each limit; conditionally conforming when it lies in the interval within w of a limit; conditionally non-conforming when it lies outside the interval by at most w; non-conforming when it lies outside by more than w.",
  conformityRuleCustomerAgreed:
    "The guard band multiplier was agreed with the customer.",
  conformityRiskFalseAccept:
    "At no point does the probability that an accepted item is non-conforming exceed {bound} %, the bound ILAC-G8:09/2019 (Table 1) attaches to this guard band; the probability was calculated at each accepted point under the distribution of its result, counting every tolerance limit.",
  conformityRiskFalseReject:
    "At no point does the probability that a rejected item is conforming exceed {bound} %, the bound ILAC-G8:09/2019 (Table 1) attaches to this guard band; the probability was calculated at each rejected point under the distribution of its result, counting every tolerance limit.",
  conformityRiskNotClaimed:
    "The risk bound ILAC-G8:09/2019 (Table 1) attaches to this guard band assumes a single tolerance limit and a normal distribution of the measurement results; the risk calculated at each point under the distribution of its result, counting every tolerance limit, does not keep that bound at every point of this certificate, so the conformance probability of each point is stated.",
  conformanceProbabilityAt: "{point}: {percent} %",
  conformanceProbabilityBasis:
    "It is the probability that the value of the measurand lies in the tolerance interval (JCGM 106:2012, 7.1), calculated under the distribution of each result: the t-distribution at the degrees of freedom the coverage factor was taken at, or the distribution of the contribution that dominates the combined uncertainty (EA-4/02 M:2022, S9.14).",
  sectionObservations: "Remarks",

  supersedes: "This certificate replaces certificate {original}.",
  supersedesWithReason:
    "This certificate replaces certificate {original} ({reason}).",

  declarationResultsScope:
    "The results relate only to the calibrated item, in the state and under the conditions in which it was received.",
  declarationReproduction:
    "This certificate shall not be reproduced except in full. Partial reproduction requires the written approval of the laboratory.",
  declarationLegalMetrology:
    "This certificate has no validity for legal metrology purposes and does not authorize the use of the instrument in consumer transactions.",
  prescribedTranslation: "Translation: {text}",
  declarationCgcreIlacMra:
    "Cgcre is a signatory to the ILAC Mutual Recognition Arrangement.",
  declarationNotAccredited:
    "The results in this certificate are not covered by the Cgcre/Inmetro accreditation.",
  declarationNotCoveredBody:
    "The results in this certificate are not covered by the laboratory's accreditation ({body}).",
  declarationNotCovered:
    "The results in this certificate are not covered by the laboratory's accreditation.",
  declarationOutsideScope:
    "This certificate is issued outside the laboratory's scope of accreditation.",
  outsideScopePointsNote:
    "The points marked with * are outside the laboratory's scope of accreditation.",
  accreditationMarkNumberLabel: "Accreditation No.",

  provenanceEngine: "engine {version}",
  provenanceMethod: "method {fingerprint}",
  provenanceResult: "result {fingerprint}",
  provenanceModule: "module SHA-256 {sha256}",
  provenanceModuleUnverified: "module SHA-256 {sha256} (not verified)",
};
