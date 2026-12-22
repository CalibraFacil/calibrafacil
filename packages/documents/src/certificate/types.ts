import type { CertificateLanguage } from "@calibra-facil/shared/certificate-language";
import type { PaperSize } from "@calibra-facil/shared/paper-size";

type CertificatePrintedIdentifier = {
  label: string;
  display: string;
};

type CertificateLabIdentity = {
  name: string;
  cnpj?: string | null;
  identifiers?: CertificatePrintedIdentifier[] | null;
  addressText?: string | null;
  phone?: string | null;
  email?: string | null;
  website?: string | null;
  logoDataUrl?: string | null;
  accreditationNumber?: string | null;
  accreditationBodyCode?: string | null;
  accreditationBody?: string | null;
};

type CertificateCalibratingBody = {
  legalName: string;
  cnpj?: string | null;
  identifiers?: CertificatePrintedIdentifier[] | null;
  addressText?: string | null;
};

type CertificateCustomer = {
  name: string;
  taxId?: string | null;
  taxIdLabel?: string | null;
  addressText?: string | null;
};

type CertificateItem = {
  description: string;
  manufacturer?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  tag?: string | null;
  inmetroRegistration?: string | null;
  capacityText?: string | null;
  divisionText?: string | null;
  conditionOnReceipt?: string | null;
  accessories?: string | null;
};

type CertificateDates = {
  receivedAtText?: string | null;
  performedAtText: string;
  issuedAtText: string;
};

type CertificateMethod = {
  name: string;
  version?: number | null;
  procedureCode?: string | null;
  referenceStandards?: string[];
};

type CertificateEnvironment = {
  temperatureText?: string | null;
  humidityText?: string | null;
  pressureText?: string | null;
  withinLimits?: boolean;
  outOfLimitsJustification?: string | null;
};

export type CertificateResultRow = {
  point: string;
  referenceValue?: string | null;
  indication?: string | null;
  measuredValue?: string | null;
  error?: string | null;
  expandedUncertainty?: string | null;
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
  outsideScope?: boolean;
};

export type CertificateResultTable = {
  title: string;
  unit?: string | null;
  note?: string | null;
  rows: CertificateResultRow[];
};

export type CertificateRepeatability = {
  unit?: string | null;
  rows: Array<{
    phase: string;
    readings: string[];
    value?: string | null;
  }>;
  note?: string | null;
};

export type CertificateEccentricity = {
  unit?: string | null;
  single?: boolean;
  rows: Array<{
    position: string;
    before?: string | null;
    after?: string | null;
    reading?: string | null;
    difference?: string | null;
  }>;
  maxDeviationText?: string | null;
  indicatorSvg?: string | null;
  note?: string | null;
};

export type CertificateCurveFit = {
  title: string;
  statements: string[];
  secondaryStatements?: string[];
  xLabel: string;
  xUnit?: string | null;
  unit?: string | null;
  parameters: Array<{
    symbol: string;
    value: string;
    standardUncertainty: string;
  }>;
  points: Array<{
    x: string;
    value: string;
    expandedUncertainty: string | null;
  }>;
};

export type CertificateStandard = {
  name: string;
  certificateNumber: string;
  issuer?: string | null;
  validUntilText?: string | null;
};

export type CertificateConformity = {
  appliesTo: string;
  specification: string;
  decisionRule: string;
  verdict: string;
  conformanceProbability?: string;
};

export type CertificateAccreditationBlock = {
  markImageDataUrl?: string | null;
  combinedMarkImageDataUrl?: string | null;
  numbersText?: string | null;
  legend: Array<{ text: string; lang?: string }>;
};

type CertificateSignatory = {
  name: string;
  role?: string | null;
  placeAndDateText?: string | null;
};

export type CalibrationCertificateData = {
  language?: CertificateLanguage;
  textRevision?: "before-1.7";
  paper?: PaperSize;
  secondary?: {
    resultTableTitles: string[];
    uncertaintyStatement: string;
    uncertaintyStatements?: string[];
    traceabilityStatementText?: string | null;
    supersedesText?: string | null;
    placeAndDateText?: string | null;
    conformity?: Omit<CertificateConformity, "specification"> | null;
  };
  certificateNumber: string;
  qrCodeDataUrl?: string | null;
  verificationUrl?: string | null;

  lab: CertificateLabIdentity;
  calibratingBody?: CertificateCalibratingBody | null;
  customer: CertificateCustomer;
  item: CertificateItem;
  dates: CertificateDates;
  method: CertificateMethod;
  locationText?: string | null;
  environment?: CertificateEnvironment | null;

  accredited: boolean;
  accreditationDeclaration?: "outside_scope" | "none";
  outsideScopeNote?: Array<{ text: string; lang?: string }> | null;
  prescribedAccreditationStatement?: { text: string; lang: string } | null;
  accreditationBlock?: CertificateAccreditationBlock | null;

  resultTables: CertificateResultTable[];
  repeatability?: CertificateRepeatability | null;
  eccentricity?: CertificateEccentricity | null;
  curveFits?: CertificateCurveFit[];
  uncertaintyStatement: string;
  uncertaintyStatements?: string[];

  standards: CertificateStandard[];
  traceabilityStatementText?: string | null;

  methodDeviations?: string | null;
  conformity?: CertificateConformity | null;
  observations?: string | null;

  supersedesText?: string | null;

  signatory: CertificateSignatory;

  provenance?: {
    engineVersion?: string | null;
    engineModuleSha256?: string | null;
    engineModuleVerified?: boolean | null;
    methodFingerprint?: string | null;
    resultFingerprint?: string | null;
  } | null;
};
