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
  eccentricityDiagramLabel: "Indicator position",
  positionFallback: "Position {n}",

  sectionUncertainty: "Measurement uncertainty",
  coverageProbabilityApproximate:
    "a coverage probability of approximately {percent} %",
  coverageProbabilityPerPoint:
    "a coverage probability recorded for each point in the calculation",
  coverageNoFactor:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k, stated for each point in the results table, corresponding to {probability}.",
  coveragePerPointStudent:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k, stated for each point in the results table, which for a t-distribution with the effective degrees of freedom ν(eff) stated in the results table corresponds to {probability}.",
  coveragePerPointNormal:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k, stated for each point in the results table, which corresponds to {probability}.",
  coverageNormal:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}, which for a normal distribution corresponds to {probability}.",
  coverageStudent:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}, which for a t-distribution corresponds to {probability}.",
  coverageInfiniteDof:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}, with ν(eff) = ∞ effective degrees of freedom, which for a normal distribution corresponds to {probability}.",
  coverageStudentDof:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}, which for a t-distribution with ν(eff) = {dof} effective degrees of freedom corresponds to {probability}.",
  coverageStudentPerPointDof:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}, which for a t-distribution with the effective degrees of freedom ν(eff) stated for each point in the results table corresponds to {probability}.",
  coverageFactorStated:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k = {k}.",
  coverageFactorPerPoint:
    "The reported measurement uncertainty is the expanded uncertainty, obtained by multiplying the combined standard uncertainty by the coverage factor k, stated for each point in the results table.",

  sectionMethodDeviations: "Deviations from the method",
  sectionConformity: "Statement of conformity",
  fieldConformityVerdict: "Result",
  fieldConformityAppliesTo: "Applies to",
  fieldConformitySpecification: "Specification",
  fieldConformityDecisionRule: "Decision rule",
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
