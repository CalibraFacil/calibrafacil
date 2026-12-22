import {
  accreditationBodyName,
  accreditationNumberText,
  resolveAccreditationScheme,
  resolveLabTimeZone,
  type CalibrationPhaseMode,
  type FormulaReportingRole,
  type MeasurementModelReportingRole,
} from "@calibra-facil/shared";
import {
  convertMassValue,
  isMassMeasurementUnit,
  type MassUnit,
} from "@calibra-facil/shared/mass-units";
import {
  ECCENTRICITY_INDICATOR_SPEC_KEY,
  type CertificateImageContext,
} from "./eccentricity-indicator.js";
import {
  formatCalendarDate,
  formatInstant,
} from "@calibra-facil/shared/format";
import { certificateVerificationUrl } from "@calibra-facil/shared/public-urls";
import type {
  MeasurementUnit,
  MethodTableColumnRole,
  MethodTableRole,
} from "@calibra-facil/shared";
import type {
  CalibrationProviderFacts,
  FrozenAccreditation,
  FrozenCalibratingBody,
  FrozenPartyIdentity,
  FrozenSignatory,
  FrozenTraceability,
} from "./frozen-content.js";
import { toRecord } from "@calibra-facil/shared/record";
import {
  formatAtDecimalPlaces,
  formatEffectiveDegreesOfFreedom,
  fractionDigitsOf,
  isIntegerDecimal,
  readReportValue,
} from "@calibra-facil/shared/decimal";

export type CertificateJobData = {
  jobId: string;
  verificationToken: string;
  certificateName?: string | null;
  organizationId?: string | null;
  organizationSlug?: string | null;
  unitId?: number | null;
  performedAt: Date | string | null;
  approvedAt: Date | string | null;
  environmentalSnapshot?: EnvironmentalSnapshot | null;
  calibrationLocationSnapshot?: CalibrationLocationSnapshot | null;
  calibrationPhaseSnapshot?: CalibrationPhaseSnapshot | null;
  lab: {
    name: string;
    cnpj?: string | null;
    accreditationNumber?: string | null;
    accreditationBodyCode?: string | null;
    accreditationBody?: string | null;
    accreditationActive?: boolean | null;
    accreditationValidFrom?: Date | string | null;
    accreditationValidUntil?: Date | string | null;
    street?: string | null;
    number?: string | null;
    complement?: string | null;
    neighbourhood?: string | null;
    city?: string | null;
    state?: string | null;
    cep?: string | null;
    phone?: string | null;
    email?: string | null;
    website?: string | null;
    logo?: string | null;
    technicalManagerName?: string | null;
    technicalManagerTitle?: string | null;
    timeZone?: string | null;
    accreditations?: FrozenAccreditation[];
  } & FrozenPartyIdentity;
  customer: {
    name: string;
    taxId?: string | null;
    phone?: string | null;
    email?: string | null;
    address: CustomerAddress | null;
  } & Omit<FrozenPartyIdentity, "address">;
  asset: {
    name: string;
    serialNumber: string;
    tag: string;
    model: string | null;
    manufacturer: string | null;
  };
  methodSnapshot: MethodSnapshot;
  assetSnapshot?: AssetSnapshot | null;
  scopeOverrideJustification?: string | null;
  standardsSnapshot: StandardSnapshot[] | null;
  methodDeviations?: string | null;
  serviceOrder?: {
    inmetroRepairMarkNumber?: string | null;
    receivedAt?: Date | string | null;
    intakeCondition?: string | null;
    accessories?: string | null;
  } | null;
  data: Record<string, unknown> | null;
  results: Record<string, unknown> | null;
  approverName: string | null;
  signatory?: FrozenSignatory | null;
  calibratingBody?: FrozenCalibratingBody | null;
  traceability?: FrozenTraceability | null;
  certificateTemplateSnapshot?: Record<string, unknown> | null;
  supersedesId?: number | null;
  supersededById?: number | null;
  amendmentNumber?: number | null;
  amendmentReason?: string | null;
  originalJobId?: string | null;
  originalApprovedAt?: Date | string | null;
  statedCoverage?: CertificateStatedCoverage | null;
};

export type StatedCoverageRow = {
  coverageFactor: string;
  effectiveDegreesOfFreedom: string | null;
  dominantDistribution?: "rectangular" | "triangular" | "uShaped";
  dominantKeptStudent?: "rectangular" | "triangular" | "uShaped";
};

export type StatedCoverageTable = {
  tableKey: string;
  phase: "before" | "after" | null;
  rows: StatedCoverageRow[];
};

export type CertificateStatedCoverage = {
  tables: StatedCoverageTable[];
};

export type CustomerAddress = {
  cep?: string;
  number?: string;
  street?: string;
  complement?: string;
  neighbourhood?: string;
  city?: string;
  state?: string;
  country?: string;
  unit?: string;
  locality?: string;
  cityCode?: string;
  subdivision?: string;
  postalCode?: string;
  addressLanguage?: "nl" | "fr" | "de";
};

type MethodInputField = {
  key: string;
  label: string;
  type: "text" | "number" | "select" | "table";
  unit?: string;
  required?: boolean;
  options?: string[];
  defaultValue?: string | number;
  source?: "manual" | "asset_spec";
  quantityKind?:
    | "indication"
    | "reference"
    | "environment"
    | "correction"
    | "tolerance"
    | "uncertainty"
    | "resolution"
    | "other";
  assetSpecKey?: string;
  allowOverride?: boolean;
  phaseBlockKey?: string;
  phaseBlockLabel?: string;
  tableRole?: MethodTableRole;
  pointColumn?: string;
  eccentricityIndicator?: {
    enabled?: boolean;
    variant?: "circular_platform" | "road_scale";
  };
  weighingRangeResolver?: {
    enabled?: boolean;
    assetSpecKey?: string;
    pointUnit?: MeasurementUnit;
    targetColumns?: {
      rangeLabel?: string;
      rangeMin?: string;
      rangeMax?: string;
      rangeUnit?: string;
      resolution?: string;
      resolutionUnit?: string;
    };
  };
  columns?: Array<{
    key: string;
    label: string;
    type: "text" | "number";
    unit?: string;
    quantityKind?:
      | "indication"
      | "reference"
      | "environment"
      | "correction"
      | "tolerance"
      | "uncertainty"
      | "resolution"
      | "other";
    role?: MethodTableColumnRole;
    phase?: "before" | "after" | "always";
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
    };
  }>;
};

type MethodFormulaReporting = {
  includeInCertificate?: boolean;
  role?: FormulaReportingRole;
  group?: "calibration_result" | "uncertainty_budget" | "raw_calculation";
  phase?: "before" | "after";
};

type MethodMeasurementModelSnapshot = {
  key: string;
  label?: string;
  outputUnit?: string;
  quantities?: unknown[];
  scope?: MethodFormulaScope;
  reporting?: {
    includeInCertificate?: boolean;
    role?: MeasurementModelReportingRole;
    phase?: "before" | "after";
  };
};

type MethodFormulaScope =
  | { kind: "scalar" }
  | { kind: "table_row"; tableKey: string };

export type MethodFormula = {
  outputKey: string;
  expression: string;
  label?: string;
  unit?: string;
  scope?: MethodFormulaScope;
  reporting?: MethodFormulaReporting;
};

type CurveFitSourceSnapshot =
  | { kind: "column"; columnKey: string }
  | { kind: "formula"; key: string }
  | { kind: "model"; key: string };

export type MethodCurveFitSnapshot = {
  key: string;
  label: string;
  tableKey: string;
  x: CurveFitSourceSnapshot;
  y: CurveFitSourceSnapshot;
  uncertainty: "stated" | "residuals";
  degree: number;
  intercept: boolean;
  center?: string | number;
  coverageProbability?: string | number;
  sharedQuantities?: string[];
  xUnit?: string;
  outputUnit?: string;
  reporting?: { includeInCertificate: boolean };
};

type MethodCertificateContent = {
  procedureCode?: string;
  referenceStandards?: string[];
  certifiedValuesDisplay?: "full" | "hidden";
  massCompositionDisplay?: "full" | "hidden";
  uncertaintyBudgetDisplay?: "full" | "hidden";
  decisionRule?: unknown;
};

export type MethodSnapshot = {
  methodId: number;
  methodName: string;
  methodVersion: number;
  dataFields?: MethodInputField[];
  formulas?: MethodFormula[];
  measurementModels?: MethodMeasurementModelSnapshot[];
  curveFits?: MethodCurveFitSnapshot[];
  certificateContent?: MethodCertificateContent | null;
  engineVersion?: string | null;
  methodFingerprint?: string | null;
};

type CertifiedValue = {
  nominal: string;
  authentication?: string | null;
  value: number;
  uncertainty: number;
  unit: string;
  maxError?: number | null;
  drift?: number | null;
  buoyancy?: number | null;
  coverageFactor?: number | null;
  compositionProfile?: boolean;
  profileKey?: string | null;
  profileClass?: string | null;
};

export type StandardSnapshot = {
  id: number;
  name: string;
  type?: string | null;
  certificateNumber: string;
  calibratedBy?: string | null;
  calibrationProvider?: CalibrationProviderFacts | null;
  calibrationDate: Date | string;
  nextCalibrationDate?: Date | string | null;
  uncertainty: number | null;
  uncertaintyUnit: string | null;
  coverageFactor: number;
  certifiedValues?: CertifiedValue[] | null;
};

export type EnvironmentalSnapshot = {
  temperature: string | null;
  humidity: string | null;
  pressure: string | null;
  recordedAt: string;
  recordedBy: string;
  limits: Record<string, unknown> | null;
  withinLimits: boolean;
  outOfLimitsJustification: string | null;
};

export type CalibrationLocationSnapshot = {
  type: "customer_site" | "lab" | "other";
  addressText: string;
  notes?: string | null;
  recordedAt?: string;
  recordedBy?: string;
};

export type CalibrationPhaseSnapshot = {
  blocks: Record<
    string,
    {
      mode: CalibrationPhaseMode;
      reason?: string | null;
    }
  >;
  recordedAt?: string;
  recordedBy?: string;
};

export type AssetSnapshot = {
  assetId: number;
  assetTypeId: number;
  assetTypeName: string;
  assetTypeSlug: string;
  baseMeasurementUnit?: MassUnit | null;
  name: string;
  tag: string;
  serialNumber: string;
  manufacturer: string | null;
  model: string | null;
  specifications: Record<string, unknown> | null;
  capturedAt: string;
};

export type BuildCertificateDataOptions = {
  accredited?: boolean;
  renderAccreditationSeal?: (
    accreditationNumber: string | null | undefined,
  ) => string;
};

type Dateish = Date | string | null | undefined;

function formatCertificateInstant(value: Dateish, timeZone: string): string {
  return formatInstant(value, "date", { empty: "", timeZone });
}

function formatCertificateCalendarDate(
  value: Dateish,
  timeZone: string,
): string {
  return formatCalendarDate(value, "date", { empty: "", timeZone });
}

function toIsoDateish(value: Dateish): string | null {
  if (!value) {
    return null;
  }

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
}

const MAX_NATURAL_DECIMALS = 6;

function formatDecimalText(value: unknown, fractionDigits?: number): string {
  const exact = readReportValue(value);
  if (exact === null) return "";
  const decimals =
    fractionDigits ??
    (isIntegerDecimal(exact)
      ? 0
      : Math.min(MAX_NATURAL_DECIMALS, Math.max(1, fractionDigitsOf(exact))));
  return formatAtDecimalPlaces(exact, decimals) ?? "";
}

function formatMeasuredValue(
  value: unknown,
  unit: string,
  fractionDigits = 1,
): string {
  return readReportValue(value) === null
    ? ""
    : `${formatDecimalText(value, fractionDigits)} ${unit}`;
}

function formatMethodValue(
  value: unknown,
  unit: unknown,
  targetUnit: unknown,
): unknown {
  if (value === null || value === undefined || value === "") return "";
  if (readReportValue(value) === null) return value;

  if (isMassMeasurementUnit(unit) && isMassMeasurementUnit(targetUnit)) {
    const converted = convertMassValue(value, unit, targetUnit);
    return formatDecimalText(converted ?? value);
  }

  return formatDecimalText(value);
}

function formatReportedDegreesOfFreedom(value: unknown): unknown {
  if (value === null || value === undefined || value === "") return "";
  if (Array.isArray(value)) {
    return value.map((item) => formatReportedDegreesOfFreedom(item));
  }
  return formatEffectiveDegreesOfFreedom(value) ?? value;
}

function formatAssetMeasurement(
  job: CertificateJobData,
  value: unknown,
  sourceUnit: unknown,
): string {
  if (readReportValue(value) === null) return "";

  const targetUnit = job.assetSnapshot?.baseMeasurementUnit;
  if (isMassMeasurementUnit(targetUnit)) {
    const unit = isMassMeasurementUnit(sourceUnit) ? sourceUnit : "g";
    const converted = convertMassValue(value, unit, targetUnit);
    if (converted !== null) {
      return `${formatDecimalText(converted)} ${targetUnit}`;
    }
  }

  return isMassMeasurementUnit(sourceUnit)
    ? `${formatDecimalText(value)} ${sourceUnit}`
    : formatDecimalText(value);
}

function getFirstWeighingRangeSpec(
  job: CertificateJobData,
): Record<string, unknown> | undefined {
  const ranges = job.assetSnapshot?.specifications?.weighingRanges;
  if (!Array.isArray(ranges)) {
    return undefined;
  }

  const firstRange = toRecord(ranges[0]);
  return Object.keys(firstRange).length > 0 ? firstRange : undefined;
}

function collectMethodDataUnits(job: CertificateJobData): Map<string, unknown> {
  const units = new Map<string, unknown>();

  for (const field of job.methodSnapshot.dataFields ?? []) {
    if (field.type === "table") {
      for (const column of field.columns ?? []) {
        if (column.unit) {
          units.set(`${field.key}.${column.key}`, column.unit);
        }
      }
      continue;
    }

    if (field.unit) {
      units.set(field.key, field.unit);
    }
  }

  return units;
}

function normalizeMethodDataDisplay(job: CertificateJobData) {
  const data = job.data ?? {};
  const units = collectMethodDataUnits(job);
  const targetUnit = job.assetSnapshot?.baseMeasurementUnit;

  const formatByPath = (value: unknown, path: string): unknown => {
    if (Array.isArray(value)) {
      return value.map((item) => formatByPath(item, path));
    }

    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(toRecord(value)).map(([key, itemValue]) => [
          key,
          formatByPath(itemValue, path ? `${path}.${key}` : key),
        ]),
      );
    }

    return formatMethodValue(value, units.get(path), targetUnit);
  };

  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, formatByPath(value, key)]),
  );
}

function normalizeMethodResultsDisplay(job: CertificateJobData) {
  const results = job.results ?? {};
  const targetUnit = job.assetSnapshot?.baseMeasurementUnit;
  const formulaUnits = new Map(
    (job.methodSnapshot.formulas ?? []).map((formula) => [
      formula.outputKey,
      formula.unit,
    ]),
  );
  const degreesOfFreedomKeys = new Set(
    (job.methodSnapshot.formulas ?? [])
      .filter(
        (formula) => formula.reporting?.role === "effective_degrees_of_freedom",
      )
      .map((formula) => formula.outputKey),
  );

  const formatResultValue = (value: unknown, unit: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map((item) => formatResultValue(item, unit));
    }

    return formatMethodValue(value, unit, targetUnit);
  };

  return Object.fromEntries(
    Object.entries(results)
      .filter(([key]) => !key.startsWith("__"))
      .map(([key, value]) => [
        key,
        degreesOfFreedomKeys.has(key)
          ? formatReportedDegreesOfFreedom(value)
          : formatResultValue(value, formulaUnits.get(key)),
      ]),
  );
}

function buildTraceabilityStatement(job: CertificateJobData): {
  bodies: string[];
  text: string;
} | null {
  const bodies = [
    ...new Set(
      (job.standardsSnapshot ?? [])
        .map((standard) => standard.calibratedBy?.trim())
        .filter((body): body is string => Boolean(body)),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));

  if (bodies.length === 0) return null;

  const list =
    bodies.length === 1
      ? bodies[0]
      : `${bodies.slice(0, -1).join(", ")} e ${bodies[bodies.length - 1]}`;

  return {
    bodies,
    text:
      "As medições realizadas são metrologicamente rastreáveis ao Sistema " +
      "Internacional de Unidades (SI) por meio dos padrões relacionados neste " +
      `certificado, calibrados por ${list}.`,
  };
}

function normalizeStandards(job: CertificateJobData) {
  const timeZone = resolveLabTimeZone(job.lab.timeZone);
  return (job.standardsSnapshot ?? []).map((standard, index) => ({
    index,
    id: standard.id,
    name: standard.name,
    type: standard.type,
    certificateNumber: standard.certificateNumber,
    issuer: standard.calibratedBy?.trim() || null,
    calibratedBy: standard.calibratedBy,
    calibrationDate: toIsoDateish(standard.calibrationDate),
    calibrationDateText: formatCertificateCalendarDate(
      standard.calibrationDate,
      timeZone,
    ),
    validUntil: toIsoDateish(standard.nextCalibrationDate),
    validUntilText: formatCertificateCalendarDate(
      standard.nextCalibrationDate,
      timeZone,
    ),
    nextCalibrationDate: toIsoDateish(standard.nextCalibrationDate),
    nextCalibrationDateText: formatCertificateCalendarDate(
      standard.nextCalibrationDate,
      timeZone,
    ),
    uncertainty: standard.uncertainty,
    uncertaintyUnit: standard.uncertaintyUnit,
    coverageFactor: standard.coverageFactor,
    certifiedValues:
      standard.certifiedValues?.map((certifiedValue, certifiedValueIndex) => ({
        index: certifiedValueIndex,
        standardIndex: index,
        standardId: standard.id,
        standardName: standard.name,
        certificateNumber: standard.certificateNumber,
        nominal: certifiedValue.nominal,
        value: certifiedValue.value,
        uncertainty: certifiedValue.uncertainty,
        unit: certifiedValue.unit,
        maxError: certifiedValue.maxError,
        drift: certifiedValue.drift,
        buoyancy: certifiedValue.buoyancy,
        coverageFactor: certifiedValue.coverageFactor,
      })) ?? [],
  }));
}

function normalizeCertifiedValues(
  standards: ReturnType<typeof normalizeStandards>,
) {
  return standards.flatMap((standard) => standard.certifiedValues);
}

function normalizeResultRows(job: CertificateJobData) {
  const results = job.results ?? {};
  const formulas = job.methodSnapshot.formulas ?? [];
  const rows = formulas
    .filter((formula) => formula.outputKey in results)
    .map((formula) => ({
      key: formula.outputKey,
      label: formula.label ?? formula.outputKey,
      value: results[formula.outputKey],
      unit: formula.unit,
      role: formula.reporting?.role,
      group: formula.reporting?.group ?? "calibration_result",
      includeInCertificate: formula.reporting?.includeInCertificate ?? true,
    }));

  const formulaKeys = new Set(formulas.map((formula) => formula.outputKey));
  for (const [key, value] of Object.entries(results)) {
    if (formulaKeys.has(key)) {
      continue;
    }

    rows.push({
      key,
      label: key,
      value,
      unit: undefined,
      role: undefined,
      group: "calibration_result",
      includeInCertificate: true,
    });
  }

  return rows;
}

function findFirstResultByRole(
  rows: ReturnType<typeof normalizeResultRows>,
  role: string,
) {
  return rows.find((row) => row.role === role) ?? null;
}

function normalizeMassCompositions(job: CertificateJobData) {
  const sources = [job.data ?? {}, job.results ?? {}];
  const compositions: Array<Record<string, unknown>> = [];

  for (const source of sources) {
    for (const [key, value] of Object.entries(source)) {
      const composition = toRecord(value);
      if (composition.kind === "mass_standard_composition") {
        compositions.push({ key, ...composition });
      }
    }
  }

  return compositions;
}

function formatCustomerAddress(
  address: CertificateJobData["customer"]["address"],
): string {
  if (!address) return "";
  return [
    [address.street, address.number].filter(Boolean).join(", "),
    address.complement,
    address.neighbourhood,
    address.city && address.state
      ? `${address.city} - ${address.state}`
      : (address.city ?? address.state),
    address.cep,
  ]
    .filter(Boolean)
    .join(" - ");
}

function formatLabAddress(job: CertificateJobData): string {
  return [
    [job.lab.street, job.lab.number].filter(Boolean).join(", "),
    job.lab.complement,
    job.lab.neighbourhood,
    job.lab.city && job.lab.state
      ? `${job.lab.city} - ${job.lab.state}`
      : (job.lab.city ?? job.lab.state),
    job.lab.cep,
  ]
    .filter(Boolean)
    .join(" - ");
}

export function buildCertificateData(
  job: CertificateJobData,
  options: BuildCertificateDataOptions = {},
): Record<string, unknown> {
  const timeZone = resolveLabTimeZone(job.lab.timeZone);
  const standards = normalizeStandards(job);
  const resultRows = normalizeResultRows(job);
  const firstWeighingRange = getFirstWeighingRangeSpec(job);
  const assetSpecifications = job.assetSnapshot?.specifications ?? {};
  const expandedUncertainty = findFirstResultByRole(
    resultRows,
    "expanded_uncertainty",
  );
  const coverageFactor = findFirstResultByRole(resultRows, "coverage_factor");
  const uncertaintyBudget = resultRows.filter(
    (row) => row.group === "uncertainty_budget",
  );
  const calibrationResults = resultRows.filter(
    (row) => row.group === "calibration_result",
  );
  const certificateAccredited = options.accredited ?? false;
  const accreditationScheme = resolveAccreditationScheme(job.lab);
  const accreditationNumberFormatted = accreditationNumberText(job.lab);
  const lab = {
    name: job.lab.name,
    cnpj: job.lab.cnpj,
    accreditationNumber: job.lab.accreditationNumber,
    accreditationNumberFormatted,
    accreditationBodyCode: job.lab.accreditationBodyCode ?? null,
    accreditationBodyName: accreditationBodyName(job.lab),
    accreditationBody: job.lab.accreditationBody,
    accreditationActive: job.lab.accreditationActive ?? false,
    accreditationSealPng:
      certificateAccredited &&
      accreditationScheme.kind === "cgcre" &&
      options.renderAccreditationSeal
        ? options.renderAccreditationSeal(job.lab.accreditationNumber)
        : null,
    address: formatLabAddress(job),
    street: job.lab.street,
    number: job.lab.number,
    complement: job.lab.complement,
    neighbourhood: job.lab.neighbourhood,
    city: job.lab.city,
    state: job.lab.state,
    cep: job.lab.cep,
    phone: job.lab.phone,
    email: job.lab.email,
    website: job.lab.website,
    technicalManagerName: job.lab.technicalManagerName,
    technicalManagerTitle: job.lab.technicalManagerTitle,
    logo: job.lab.logo,
  };

  return {
    raw: job,
    snapshots: {
      method: job.methodSnapshot,
      asset: job.assetSnapshot,
      standards: job.standardsSnapshot,
      environmental: job.environmentalSnapshot,
      calibrationLocation: job.calibrationLocationSnapshot,
      calibrationPhase: job.calibrationPhaseSnapshot,
      certificateTemplate: job.certificateTemplateSnapshot,
    },
    lab,
    organization: lab,
    accreditation: {
      accredited: certificateAccredited,
      labActive: job.lab.accreditationActive ?? false,
      number: job.lab.accreditationNumber,
      numberFormatted: accreditationNumberFormatted,
      body: job.lab.accreditationBody,
      bodyCode: job.lab.accreditationBodyCode ?? null,
      bodyName: accreditationBodyName(job.lab),
      scheme: accreditationScheme.kind,
    },
    customer: {
      name: job.customer.name,
      taxId: job.customer.taxId,
      address: formatCustomerAddress(job.customer.address),
      phone: job.customer.phone,
      email: job.customer.email,
    },
    asset: {
      kind: job.asset.name,
      serialNumber: job.asset.serialNumber,
      tag: job.asset.tag,
      model: job.asset.model,
      manufacturer: job.asset.manufacturer,
      measurementUnit: job.assetSnapshot?.baseMeasurementUnit,
      baseMeasurementUnit: job.assetSnapshot?.baseMeasurementUnit,
      capacity: assetSpecifications.capacity,
      capacityText: formatAssetMeasurement(
        job,
        assetSpecifications.capacity,
        assetSpecifications.capacityUnit ?? firstWeighingRange?.rangeUnit,
      ),
      division: assetSpecifications.resolution,
      divisionText: formatAssetMeasurement(
        job,
        assetSpecifications.resolution,
        assetSpecifications.resolutionUnit ??
          firstWeighingRange?.resolutionUnit,
      ),
      inmetroRegistration: assetSpecifications.inmetroRegistration,
    },
    certificate: {
      number: job.jobId,
      name: job.certificateName,
      verificationUrl: certificateVerificationUrl(job.verificationToken),
      issuedAt: toIsoDateish(job.approvedAt),
      issuedAtText: formatCertificateInstant(job.approvedAt, timeZone),
      supersedesId: job.supersedesId,
      supersededById: job.supersededById,
      amendmentNumber: job.amendmentNumber,
      amendmentReason: job.amendmentReason,
      originalJobId: job.originalJobId,
      originalApprovedAt: toIsoDateish(job.originalApprovedAt),
    },
    job: {
      id: job.jobId,
      performedAt: toIsoDateish(job.performedAt),
      performedAtText: formatCertificateInstant(job.performedAt, timeZone),
      location: job.calibrationLocationSnapshot?.addressText,
      locationType: job.calibrationLocationSnapshot?.type,
    },
    method: {
      id: job.methodSnapshot.methodId,
      name: job.methodSnapshot.methodName,
      version: job.methodSnapshot.methodVersion,
      procedureCode: job.methodSnapshot.certificateContent?.procedureCode,
      referenceStandards:
        job.methodSnapshot.certificateContent?.referenceStandards ?? [],
      referenceStandardsText:
        job.methodSnapshot.certificateContent?.referenceStandards
          ?.filter((item) => item.trim())
          .join(" e ") ?? "",
    },
    methodSnapshot: job.methodSnapshot,
    assetSnapshot: job.assetSnapshot,
    standardsSnapshot: job.standardsSnapshot,
    environmentalSnapshot: job.environmentalSnapshot,
    calibrationLocationSnapshot: job.calibrationLocationSnapshot,
    calibrationPhaseSnapshot: job.calibrationPhaseSnapshot,
    certificateTemplateSnapshot: job.certificateTemplateSnapshot,
    serviceOrder: {
      inmetroRepairMarkNumber: job.serviceOrder?.inmetroRepairMarkNumber,
      receivedAt: toIsoDateish(job.serviceOrder?.receivedAt ?? null),
      receivedAtText: formatCertificateInstant(
        job.serviceOrder?.receivedAt,
        timeZone,
      ),
      intakeCondition: job.serviceOrder?.intakeCondition ?? null,
      accessories: job.serviceOrder?.accessories ?? null,
    },
    methodDeviations: job.methodDeviations?.trim() || null,
    traceabilityStatement: buildTraceabilityStatement(job),
    graphics: {
      eccentricityIndicator: null,
      eccentricityIndicatorPosition:
        job.assetSnapshot?.specifications?.[ECCENTRICITY_INDICATOR_SPEC_KEY] ??
        job.data?.[ECCENTRICITY_INDICATOR_SPEC_KEY],
    },
    environment: {
      temperature: job.environmentalSnapshot?.temperature,
      temperatureText: formatMeasuredValue(
        job.environmentalSnapshot?.temperature,
        "ºC",
      ),
      relativeHumidity: job.environmentalSnapshot?.humidity,
      relativeHumidityText: formatMeasuredValue(
        job.environmentalSnapshot?.humidity,
        "%",
      ),
      pressure: job.environmentalSnapshot?.pressure,
      pressureText: formatMeasuredValue(
        job.environmentalSnapshot?.pressure,
        "hPa",
      ),
      recordedAt: job.environmentalSnapshot?.recordedAt,
      recordedBy: job.environmentalSnapshot?.recordedBy,
      withinLimits: job.environmentalSnapshot?.withinLimits,
      outOfLimitsJustification:
        job.environmentalSnapshot?.outOfLimitsJustification,
    },
    standards,
    traceability: standards,
    certifiedValues: normalizeCertifiedValues(standards),
    resultRows,
    calibrationResults,
    uncertainty: {
      expanded: expandedUncertainty,
      coverageFactor,
      budget: uncertaintyBudget,
    },
    uncertaintyBudget,
    massCompositions: normalizeMassCompositions(job),
    calibrationPhase: job.calibrationPhaseSnapshot,
    approval: {
      approvedBy: {
        name: job.approverName,
      },
    },
    results: job.results,
    resultsDisplay: normalizeMethodResultsDisplay(job),
    data: job.data,
    dataDisplay: normalizeMethodDataDisplay(job),
  };
}

export function certificateImageContextFromJob(
  job: CertificateJobData,
): CertificateImageContext {
  return {
    dataFields: job.methodSnapshot?.dataFields,
    specifications: job.assetSnapshot?.specifications ?? null,
    data: job.data,
  };
}
