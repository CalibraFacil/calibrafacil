import type { CertificateLayoutGap } from "@calibra-facil/contracts/certificate-render-failure";
import {
  calibratingBodyAddressText,
  certificateCustomerIdentifier,
  certificateLabIdentifiers,
  foreignSchemeLabel,
  normalizedDocumentCountry,
  postalAddressFromRecord,
  postalAddressText,
  printsAsBrazil,
  recordedExecutionEngine,
  recordedResultFingerprint,
  renderEccentricityIndicatorSvgMarkup,
  certificateImageContextFromJob,
  certificateAccreditationRulesFor,
  certificateContentRulesFor,
  certificateMarkRulesFor,
  certificateTextRevisionFor,
  certificateTypographyFor,
  type CertificateInput,
  type CertificateAccreditationRules,
  type CertificateContentRules,
  type CertificateJobData,
  type CertificateMarkRules,
  type CertificateTextRevision,
  type CertificateTypography,
} from "@calibra-facil/certificate-data";
import {
  absoluteDecimal,
  canonicalDecimalText,
  canonicalTextOf,
  compareDecimals,
  type CoverageFactorOf,
  type ExactDecimal,
  formatAsRecorded,
  isZeroDecimal,
  leadingDigitExponent,
  formatGroupedUpToDecimalPlaces,
  formatAtDecimalPlaces,
  formatOnReportGrid,
  formatStatedDegreesOfFreedom,
  localizeDecimalText,
  readReportValue,
  reportGrid,
  roundMeasurementForReport,
  type ReportGrid,
} from "@calibra-facil/shared/decimal";
import {
  accreditationBodyRules,
  accreditationNumberText,
  bodyStatementFor,
  fillBodyStatement,
  fillMarkLegend,
  markLegendLinesFor,
  isAccreditationSealEligible,
  resolveAccreditationScheme,
  resolveLabTimeZone,
} from "@calibra-facil/shared";
import {
  CERTIFICATE_FORMAT_LOCALES,
  DEFAULT_CERTIFICATE_LANGUAGE,
  certificateLanguageParts,
  type CertificateLanguage,
} from "@calibra-facil/shared/certificate-language";
import {
  formatCalendarDate,
  formatInstant,
  formatList,
  withFormatLocale,
} from "@calibra-facil/shared/format";
import {
  certificateMessages,
  certificateTextChangedSince,
  fillMessage,
  secondaryCertificateMessages,
  type CalibrationCertificateData,
  type CertificateConformity,
  type CertificateMessages,
  type CertificateResultRow,
  type CertificateResultTable,
  type CertificateStandard,
} from "@calibra-facil/documents";
import { certificateVerificationUrl } from "@calibra-facil/shared/public-urls";
import { formatCnpj } from "@calibra-facil/shared/cnpj";
import type { PaperSize } from "@calibra-facil/shared/paper-size";
import {
  buildCoverageStatement,
  certificateCoverage,
  type CertificateCoverage,
  type CoverageRowFacts,
} from "./coverage-statement";
import { buildConformityStatement } from "./conformity-statement";
import {
  certificateResultSets,
  rowCoverageOf,
  sameResultSet,
  withStatedCoverage,
  type CertificateResultsSource,
} from "./stated-coverage";
import {
  columnWithRole,
  declaredTable,
  pointColumnUnitOf,
  readingColumnInPhase,
  readingColumns,
  recordedResultSource,
  reportedResultSets,
  reportedPointLabel,
  reportedValues,
  resultValueOutput,
  type ReportedOutput,
  type ReportedPhase,
  type ReportedResultSet,
} from "@calibra-facil/shared/measurement-report";
import {
  assetResolutionIn,
  pointOfRow,
  tableFieldOf,
  tableLabelOf,
  tableRowsOf,
} from "./point-labels";

export type LayoutDataResult =
  | { ok: true; data: CalibrationCertificateData }
  | { ok: false; reasons: CertificateLayoutGap[] };

function numbered(template: string, index: number): string {
  return fillMessage(template, { n: index + 1 });
}

type RowGaps = CertificateLayoutGap[];

function shown(output: ReportedOutput | undefined): ReportedOutput | null {
  return output && output.includeInCertificate ? output : null;
}

function resolvePointLabels(
  job: CertificateResultsSource,
  tableKey: string,
  grids: ReadonlyArray<ReportGrid | null>,
  m: CertificateMessages,
): string[] {
  const rows = tableRowsOf(job, tableKey);
  const field = tableFieldOf(job, tableKey);
  const fallbackResolution = assetResolutionIn(job, pointColumnUnitOf(field));
  return grids.map(
    (grid, index) =>
      reportedPointLabel(field, rows[index], { grid, fallbackResolution }) ??
      numbered(m.pointFallback, index),
  );
}

function resultsTableTitle(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  named: boolean,
  m: CertificateMessages,
): string {
  const phaseTitle =
    set.phase === "before"
      ? m.resultsTableBefore
      : set.phase === "after"
        ? m.resultsTableAfter
        : m.resultsTableSingle;
  if (!named) return phaseTitle;
  const label = tableFieldOf(job, set.tableKey ?? "")?.label?.trim();
  if (!label) return phaseTitle;
  return set.phase === null ? label : `${label} — ${phaseTitle}`;
}

type BuiltResultTable = {
  table: CertificateResultTable;
  coverageRows: CoverageRowFacts[];
  coverage: CertificateCoverage;
};

type ResultTableBuild = {
  built: BuiltResultTable | null;
  ambiguous: string[];
  gaps: RowGaps;
};

function tableCoverage(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  rowCount: number,
): CertificateCoverage {
  const coverages = Array.from({ length: rowCount }, (_, index) =>
    rowCoverageOf(job, set, index),
  );
  const kinds = new Set(
    coverages.map((coverage) =>
      coverage?.kind === "dominant_distribution"
        ? "probability"
        : (coverage?.kind ?? null),
    ),
  );
  const probabilities = new Set(
    coverages.map((coverage) =>
      coverage ? (canonicalTextOf(coverage.probability) ?? "") : "",
    ),
  );
  const [first] = coverages;
  if (first == null || kinds.size !== 1 || probabilities.size !== 1) {
    return { kind: "per_point" };
  }
  return first.kind === "factor"
    ? { kind: "factor", probability: first.probability }
    : { kind: "probability", probability: first.probability };
}

function buildResultTable(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  named: boolean,
  m: CertificateMessages,
  outsideRows: ReadonlySet<string>,
): ResultTableBuild {
  const tableKey = set.tableKey ?? "";
  const ofTable = { tableKey, tableLabel: tableLabelOf(job, tableKey) };
  if (set.ambiguous.length > 0) {
    return { built: null, ambiguous: set.ambiguous, gaps: [] };
  }
  const anchor = resultValueOutput(set);
  if (!anchor) {
    return {
      built: null,
      ambiguous: [],
      gaps: [
        { gap: "result_role_undeclared", role: "result_value", ...ofTable },
      ],
    };
  }
  const outputs = set.outputs;
  const source = recordedResultSource(job.results);
  const values = (output: ReportedOutput | null | undefined) =>
    output ? reportedValues(output, source) : [];

  const errorValues = values(shown(outputs.primary_result));
  const measuredValues = values(shown(outputs.measured_value));
  const indicationValues = values(shown(outputs.mean_indication));
  const referenceValues = values(shown(outputs.reference_value));
  const anchorValues = values(anchor);
  const uncertaintyValues = values(outputs.expanded_uncertainty);

  const gaps: RowGaps = [];
  const rowCount = anchorValues.length;
  if (rowCount === 0) return { built: null, ambiguous: [], gaps };

  const stated = (job.statedCoverage?.tables ?? []).find((table) =>
    sameResultSet(table, set),
  );
  if (!stated || stated.rows.length !== rowCount) {
    return {
      built: null,
      ambiguous: [],
      gaps: [{ gap: "coverage_unchecked" }],
    };
  }

  const unit = anchor.unit ?? null;
  const grids = Array.from({ length: rowCount }, (_, index) =>
    reportGrid(uncertaintyValues[index]),
  );
  const points = resolvePointLabels(job, tableKey, grids, m);

  const rows: CertificateResultRow[] = [];
  const coverageRows: CoverageRowFacts[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    const grid = grids[index] ?? null;
    const rounded = roundMeasurementForReport(
      anchorValues[index],
      uncertaintyValues[index],
    );
    const at = {
      ...ofTable,
      row: index,
      point: pointOfRow(job, tableKey, index, grid),
    };
    if (rounded === null) {
      gaps.push({ gap: "result_role_uncomputed", role: "result_value", ...at });
    }
    if (!rounded?.uncertainty) {
      gaps.push({
        gap: "result_role_uncomputed",
        role: "expanded_uncertainty",
        ...at,
      });
    }
    const statedRow = stated.rows[index];
    const coverageFactor = statedRow
      ? localizeDecimalText(statedRow.coverageFactor)
      : null;
    const effectiveDegreesOfFreedom =
      statedRow?.effectiveDegreesOfFreedom != null
        ? formatStatedDegreesOfFreedom(statedRow.effectiveDegreesOfFreedom)
        : null;
    coverageRows.push({
      coverageFactor,
      effectiveDegreesOfFreedom,
      ...(statedRow?.dominantDistribution
        ? { dominantDistribution: statedRow.dominantDistribution }
        : {}),
      ...(statedRow?.dominantKeptStudent
        ? { dominantKeptStudent: statedRow.dominantKeptStudent }
        : {}),
    });

    rows.push({
      point: points[index] ?? numbered(m.pointFallback, index),
      referenceValue: formatOnReportGrid(referenceValues[index], grid),
      indication: formatOnReportGrid(indicationValues[index], grid),
      measuredValue: formatOnReportGrid(measuredValues[index], grid),
      error: formatOnReportGrid(errorValues[index], grid),
      expandedUncertainty: rounded?.uncertainty ?? null,
      coverageFactor,
      effectiveDegreesOfFreedom,
      ...(outsideRows.has(outsideRowKey(tableKey, index))
        ? { outsideScope: true }
        : {}),
    });
  }

  return {
    built: {
      table: {
        title: resultsTableTitle(job, set, named, m),
        unit,
        rows,
      },
      coverageRows,
      coverage: tableCoverage(job, set, rowCount),
    },
    ambiguous: [],
    gaps,
  };
}

function outsideRowKey(tableKey: string, rowIndex: number): string {
  return `${tableKey}#${rowIndex}`;
}

function buildResultTables(
  job: CertificateResultsSource,
  m: CertificateMessages,
  outsideRows: ReadonlySet<string> = new Set(),
): { built: BuiltResultTable[]; ambiguous: string[]; gaps: RowGaps } {
  const sets = certificateResultSets(job);
  const named = new Set(sets.map((set) => set.tableKey)).size > 1;
  const built: BuiltResultTable[] = [];
  const ambiguous: string[] = [];
  const gaps: RowGaps = [];
  for (const set of sets) {
    const result = buildResultTable(job, set, named, m, outsideRows);
    if (result.built) built.push(result.built);
    ambiguous.push(...result.ambiguous);
    gaps.push(...result.gaps);
  }
  const unique = new Map(gaps.map((gap) => [JSON.stringify(gap), gap]));
  return { built, ambiguous, gaps: [...unique.values()] };
}

function coverageStatements(
  built: readonly BuiltResultTable[],
  m: CertificateMessages,
  titles: readonly string[],
  statesEvaluationGuide: boolean,
): string[] {
  const sentences = built.map((entry) =>
    buildCoverageStatement({
      rows: entry.coverageRows,
      coverage: entry.coverage,
      messages: m,
      statesEvaluationGuide,
    }),
  );
  if (new Set(sentences).size <= 1) return sentences.slice(0, 1);
  return sentences.map((sentence, index) =>
    fillMessage(m.coverageStatementForTable, {
      table: titles[index] ?? "",
      statement: sentence,
    }),
  );
}

const APPROVAL_GAPS: ReadonlySet<CertificateLayoutGap["gap"]> = new Set([
  "missing_approval_date",
  "missing_approver",
  "invalid_dates",
]);

export function certificateResultGaps(
  source: CertificateResultsSource,
  coverageFactorOf: CoverageFactorOf,
): CertificateLayoutGap[] {
  const checked = withStatedCoverage(source, coverageFactorOf);
  if (!checked.ok) return checked.gaps;
  const job = checked.job;
  return withFormatLocale(
    CERTIFICATE_FORMAT_LOCALES[DEFAULT_CERTIFICATE_LANGUAGE],
    () => {
      const gaps: CertificateLayoutGap[] = [];
      if (certificateResultSets(job).length === 0) {
        return [{ gap: "no_results_table" }];
      }
      const coverage = certificateCoverage(job.results);
      if (!coverage.ok) gaps.push({ gap: coverage.code });
      const built = buildResultTables(
        job,
        certificateMessages(DEFAULT_CERTIFICATE_LANGUAGE),
      );
      if (built.ambiguous.length > 0) {
        gaps.push({ gap: "ambiguous_formulas", columns: built.ambiguous });
      }
      gaps.push(...built.gaps);
      if (
        coverage.ok &&
        built.built.length === 0 &&
        built.ambiguous.length === 0 &&
        built.gaps.length === 0
      ) {
        const [first] = certificateResultSets(job);
        const tableKey = first?.tableKey ?? "";
        gaps.push({
          gap: "no_result_points",
          tableKey,
          tableLabel: tableLabelOf(job, tableKey),
        });
      }
      gaps.push(...inputBlockGaps(job));
      return gaps.filter((gap) => !APPROVAL_GAPS.has(gap.gap));
    },
  );
}

function certificateTimeZone(job: CertificateJobData): string {
  return resolveLabTimeZone(job.lab.timeZone);
}

function buildStandards(job: CertificateJobData): CertificateStandard[] {
  const timeZone = certificateTimeZone(job);
  return (job.standardsSnapshot ?? []).map((standard) => ({
    name: standard.name,
    certificateNumber: standard.certificateNumber,
    issuer: standard.calibratedBy?.trim() || null,
    validUntilText:
      formatCalendarDate(standard.nextCalibrationDate, "date", {
        empty: "",
        timeZone,
      }) || null,
  }));
}

function buildTraceabilityStatement(job: CertificateJobData): string | null {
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

  return (
    "As medições realizadas são metrologicamente rastreáveis ao Sistema " +
    "Internacional de Unidades (SI) por meio dos padrões relacionados neste " +
    `certificado, calibrados por ${list}.`
  );
}

function buildVerifiedTraceabilityStatement(
  job: CertificateJobData,
  m: CertificateMessages,
): string | null {
  const traceability = job.traceability;
  if (!traceability?.verified || traceability.providers.length === 0) {
    return null;
  }
  const entries = traceability.providers.map((provider) =>
    fillMessage(m.traceabilityProvider, {
      name: provider.name,
      number: provider.accreditationNumber,
    }),
  );
  return fillMessage(m.traceabilityVerified, {
    laboratories: formatList(entries),
  });
}

function joinAddress(job: CertificateJobData): string | null {
  const { street, number, complement, neighbourhood, city, state, cep } =
    job.lab;
  const line = [
    [street, number].filter(Boolean).join(", "),
    complement,
    neighbourhood,
  ]
    .filter(Boolean)
    .join(" — ");
  const place = [[city, state].filter(Boolean).join("/"), cep]
    .filter(Boolean)
    .join(" — ");
  const full = [line, place].filter(Boolean).join(" — ");
  return full || null;
}

function customerAddress(job: CertificateJobData): string | null {
  const address = job.customer.address;
  if (!address) return null;
  const line = [address.street, address.number].filter(Boolean).join(", ");
  const place = [
    [address.city, address.state].filter(Boolean).join("/"),
    address.cep,
  ]
    .filter(Boolean)
    .join(" — ");
  const full = [line, address.neighbourhood, place].filter(Boolean).join(" — ");
  return full || null;
}

export type FrozenSealForLayout = {
  verdict?: unknown;
  outsidePointsMarked?: boolean;
  scopeEvaluation?: {
    findings?: ReadonlyArray<{
      kind: string;
      tableKey?: string | null;
      rowIndex?: number | null;
    }> | null;
  } | null;
};
function labAddressText(job: CertificateJobData): string | null {
  if (printsAsBrazil(job.lab.country) || !job.lab.address) {
    return joinAddress(job);
  }
  return postalAddressText(job.lab.address);
}

type FrozenBody = NonNullable<CertificateJobData["calibratingBody"]>;

function bodyCountry(body: FrozenBody, job: CertificateJobData) {
  return body.country !== undefined ? body.country : job.lab.country;
}

function bodyAddressText(
  body: FrozenBody,
  job: CertificateJobData,
): string | null {
  if (printsAsBrazil(bodyCountry(body, job)) || !body.address) {
    return calibratingBodyAddressText(body);
  }
  return postalAddressText(body.address);
}

function customerCountry(job: CertificateJobData): string | null {
  return (
    normalizedDocumentCountry(job.customer.country) ??
    normalizedDocumentCountry(job.customer.address?.country) ??
    (printsAsBrazil(job.lab.country)
      ? null
      : normalizedDocumentCountry(job.lab.country))
  );
}

function customerAddressText(job: CertificateJobData): string | null {
  const country = customerCountry(job);
  const address = job.customer.address;
  if (printsAsBrazil(country) || !address) return customerAddress(job);
  return postalAddressText(postalAddressFromRecord(country, address));
}

function customerBlock(
  job: CertificateJobData,
): CalibrationCertificateData["customer"] {
  const addressText = customerAddressText(job);
  if (printsAsBrazil(job.lab.country)) {
    const label = foreignSchemeLabel(job.customer.identifiers);
    return {
      name: job.customer.name,
      taxId: job.customer.taxId,
      ...(label ? { taxIdLabel: label } : {}),
      addressText,
    };
  }
  const printed = job.customer.identifiers
    ? certificateCustomerIdentifier(job.lab.country, job.customer.identifiers)
    : null;
  return {
    name: job.customer.name,
    taxId: printed?.display ?? null,
    ...(printed?.label ? { taxIdLabel: printed.label } : {}),
    addressText,
  };
}

export type BuildLayoutDataOptions = {
  qrCodeDataUrl?: string | null;
  accredited?: boolean;
  accreditationRules?: CertificateAccreditationRules;
  seal?: FrozenSealForLayout | null;
  verificationUrl?: string;
  contentRules?: CertificateContentRules;
  typography?: CertificateTypography;
  textRevision?: CertificateTextRevision;
  markRules?: CertificateMarkRules;
  paper?: PaperSize;
  language?: CertificateLanguage;
  firstIssuance?: boolean;
};

function buildProvenance(
  job: CertificateJobData,
): CalibrationCertificateData["provenance"] {
  const engine = recordedExecutionEngine(job.results);
  const resultFingerprint = recordedResultFingerprint(job.results);
  const methodFingerprint = job.methodSnapshot?.methodFingerprint ?? null;
  if (!engine && !methodFingerprint && !resultFingerprint) return null;
  return {
    engineVersion: engine?.engineVersion ?? null,
    engineModuleSha256: engine?.moduleSha256 ?? null,
    engineModuleVerified: engine?.moduleVerified ?? null,
    methodFingerprint,
    resultFingerprint,
  };
}

export function buildCheckedCertificateLayoutData(
  job: CertificateJobData,
  coverageFactorOf: CoverageFactorOf,
  options: BuildLayoutDataOptions = {},
): LayoutDataResult {
  const checked = withStatedCoverage(job, coverageFactorOf);
  if (!checked.ok) return { ok: false, reasons: checked.gaps };
  return buildCertificateLayoutData(checked.job, options);
}

export function frozenLayoutOptions(
  input: CertificateInput,
  firstIssuance: boolean,
): BuildLayoutDataOptions {
  const version = input.layout.version;
  return {
    contentRules: certificateContentRulesFor(version),
    accreditationRules: certificateAccreditationRulesFor(version),
    firstIssuance,
    typography: certificateTypographyFor(version),
    textRevision: certificateTextRevisionFor(version),
    markRules: certificateMarkRulesFor(version),
    ...(input.paper ? { paper: input.paper } : {}),
    language: input.language ?? DEFAULT_CERTIFICATE_LANGUAGE,
    accredited: input.seal.accredited,
    seal: input.seal,
    verificationUrl: input.verificationUrl,
  };
}

function conformityIn(
  job: CertificateJobData,
  m: CertificateMessages,
): CertificateConformity | null {
  const sets = certificateResultSets(job);
  const named = new Set(sets.map((set) => set.tableKey)).size > 1;
  return buildConformityStatement(
    job,
    sets,
    (set) => resultsTableTitle(job, set, named, m),
    m,
  );
}

export function buildCertificateLayoutData(
  job: CertificateJobData,
  options: BuildLayoutDataOptions = {},
): LayoutDataResult {
  const language = options.language ?? DEFAULT_CERTIFICATE_LANGUAGE;
  return withFormatLocale(CERTIFICATE_FORMAT_LOCALES[language], () =>
    buildLayoutDataIn(job, options, language),
  );
}

function buildLayoutDataIn(
  job: CertificateJobData,
  options: BuildLayoutDataOptions,
  language: CertificateLanguage,
): LayoutDataResult {
  const textRevision = options.textRevision ?? "current";
  const m = certificateMessages(language, textRevision);
  const reasons: CertificateLayoutGap[] = [];

  const hasResultSets = certificateResultSets(job).length > 0;
  if (!hasResultSets) {
    reasons.push({ gap: "no_results_table" });
  }

  const coverage = certificateCoverage(job.results);
  if (!coverage.ok) {
    reasons.push({ gap: coverage.code });
  }

  const accreditation = scopeAccreditationLayout(job, options, language, m);
  const built =
    hasResultSets && coverage.ok
      ? buildResultTables(job, m, accreditation.outsideRows)
      : { built: [], ambiguous: [], gaps: [] };
  const tables = built.built.map((entry) => entry.table);
  if (built.ambiguous.length > 0) {
    reasons.push({ gap: "ambiguous_formulas", columns: built.ambiguous });
  }
  reasons.push(...built.gaps);
  if (
    hasResultSets &&
    coverage.ok &&
    tables.length === 0 &&
    built.ambiguous.length === 0 &&
    built.gaps.length === 0
  ) {
    const [first] = certificateResultSets(job);
    const tableKey = first?.tableKey ?? "";
    reasons.push({
      gap: "no_result_points",
      tableKey,
      tableLabel: tableLabelOf(job, tableKey),
    });
  }

  if (!job.approvedAt) {
    reasons.push({ gap: "missing_approval_date" });
  }
  if (!job.approverName) {
    reasons.push({ gap: "missing_approver" });
  }

  const m2 = secondaryCertificateMessages(language, textRevision);
  const indicatorSvg = renderEccentricityIndicatorSvgMarkup(
    certificateImageContextFromJob(job),
    job.data ?? {},
    {
      label: m.eccentricityDiagramLabel,
      ...(m2 ? { secondaryLabel: m2.eccentricityDiagramLabel } : {}),
    },
  );
  const eccentricity = buildEccentricity(job, indicatorSvg, m);
  const repeatability = buildRepeatability(job, m);
  reasons.push(...eccentricity.gaps, ...repeatability.gaps);

  if (reasons.length > 0 || !coverage.ok) return { ok: false, reasons };

  const accredited =
    options.accredited ??
    isAccreditationSealEligible({
      lab: job.lab,
      methodAccreditedScope: job.methodSnapshot?.accreditedScope,
      scopeOverrideJustification: job.scopeOverrideJustification,
      atDate: new Date(),
    });

  const statesEvaluationGuide =
    accredited &&
    accreditationBodyRules(job.lab.accreditationBodyCode)
      .statesUncertaintyEvaluationGuide;
  const statements = coverageStatements(
    built.built,
    m,
    tables.map((table) => table.title),
    statesEvaluationGuide,
  );

  const performedAtText =
    formatInstant(job.performedAt, "date", {
      empty: "",
      timeZone: certificateTimeZone(job),
    }) || null;
  const issuedAtText =
    formatInstant(job.approvedAt, "date", {
      empty: "",
      timeZone: certificateTimeZone(job),
    }) || null;
  if (!performedAtText || !issuedAtText) {
    return {
      ok: false,
      reasons: [{ gap: "invalid_dates" }],
    };
  }

  const current = options.contentRules === "current";
  const verified =
    current ||
    options.firstIssuance === true ||
    language !== DEFAULT_CERTIFICATE_LANGUAGE;
  const calibratingBody = current ? (job.calibratingBody ?? null) : null;
  const brazilianLab = calibratingBody
    ? printsAsBrazil(bodyCountry(calibratingBody, job))
    : printsAsBrazil(job.lab.country);

  const marks = bodyMarksLayout(job, options, language, m);
  const earlierText: Pick<CalibrationCertificateData, "textRevision"> =
    certificateTextChangedSince(language, textRevision)
      ? { textRevision: "before-1.7" }
      : {};

  const data: CalibrationCertificateData = {
    ...(language === DEFAULT_CERTIFICATE_LANGUAGE ? {} : { language }),
    ...earlierText,
    ...(options.paper === "Letter" ? { paper: options.paper } : {}),
    certificateNumber: job.jobId,
    qrCodeDataUrl: options.qrCodeDataUrl ?? null,
    verificationUrl:
      options.verificationUrl ??
      certificateVerificationUrl(job.verificationToken),

    ...(calibratingBody
      ? {
          calibratingBody: brazilianLab
            ? {
                legalName: calibratingBody.legalName,
                cnpj: calibratingBody.cnpj
                  ? formatCnpj(calibratingBody.cnpj)
                  : null,
                addressText: calibratingBodyAddressText(calibratingBody),
              }
            : {
                legalName: calibratingBody.legalName,
                cnpj: null,
                identifiers: certificateLabIdentifiers(
                  bodyCountry(calibratingBody, job),
                  calibratingBody.identifiers,
                ),
                addressText: bodyAddressText(calibratingBody, job),
              },
        }
      : {}),

    lab: {
      name: job.lab.name,
      ...(brazilianLab
        ? {
            cnpj: calibratingBody
              ? calibratingBody.cnpj
                ? formatCnpj(calibratingBody.cnpj)
                : null
              : job.lab.cnpj,
          }
        : {
            cnpj: null,
            identifiers: calibratingBody
              ? certificateLabIdentifiers(
                  bodyCountry(calibratingBody, job),
                  calibratingBody.identifiers,
                )
              : certificateLabIdentifiers(job.lab.country, job.lab.identifiers),
          }),
      addressText: calibratingBody
        ? bodyAddressText(calibratingBody, job)
        : labAddressText(job),
      phone: job.lab.phone,
      email: job.lab.email,
      website: job.lab.website,
      logoDataUrl: job.lab.logo,
      accreditationNumber: marks.labNumber ?? job.lab.accreditationNumber,
      ...(job.lab.accreditationBodyCode !== undefined
        ? {
            accreditationBodyCode: job.lab.accreditationBodyCode,
            accreditationBody: job.lab.accreditationBody,
          }
        : {}),
    },
    customer: customerBlock(job),
    item: {
      description: job.asset.name,
      manufacturer: job.asset.manufacturer,
      model: job.asset.model,
      serialNumber: job.asset.serialNumber,
      tag: job.asset.tag,
      inmetroRegistration: asTrimmedString(
        job.assetSnapshot?.specifications?.inmetroRegistration,
      ),
      conditionOnReceipt: job.serviceOrder?.intakeCondition ?? null,
      accessories: job.serviceOrder?.accessories ?? null,
    },
    dates: {
      receivedAtText:
        formatInstant(job.serviceOrder?.receivedAt, "date", {
          empty: "",
          timeZone: certificateTimeZone(job),
        }) || null,
      performedAtText,
      issuedAtText,
    },
    method: {
      name: job.methodSnapshot.methodName,
      version: job.methodSnapshot.methodVersion,
      procedureCode: job.methodSnapshot.certificateContent?.procedureCode,
      referenceStandards:
        job.methodSnapshot.certificateContent?.referenceStandards ?? [],
    },
    locationText: job.calibrationLocationSnapshot?.addressText ?? null,
    environment: job.environmentalSnapshot
      ? {
          temperatureText: formatEnvironment(
            job.environmentalSnapshot.temperature,
            celsiusSymbol(language, options.typography ?? "si"),
          ),
          humidityText: formatEnvironment(
            job.environmentalSnapshot.humidity,
            "%",
          ),
          pressureText: formatEnvironment(
            job.environmentalSnapshot.pressure,
            "hPa",
          ),
          withinLimits: job.environmentalSnapshot.withinLimits,
          outOfLimitsJustification:
            job.environmentalSnapshot.outOfLimitsJustification,
        }
      : null,

    accredited,
    ...accreditation.data,
    ...(marks.block ? { accreditationBlock: marks.block } : {}),
    resultTables: tables,
    uncertaintyStatement: statements.join(" "),
    ...(statements.length > 1 ? { uncertaintyStatements: statements } : {}),

    standards: buildStandards(job),
    traceabilityStatementText: verified
      ? buildVerifiedTraceabilityStatement(job, m)
      : buildTraceabilityStatement(job),

    methodDeviations: job.methodDeviations?.trim() || null,
    conformity: conformityIn(job, m),

    supersedesText: job.originalJobId
      ? job.amendmentReason
        ? fillMessage(m.supersedesWithReason, {
            original: job.originalJobId,
            reason: job.amendmentReason,
          })
        : fillMessage(m.supersedes, { original: job.originalJobId })
      : null,

    signatory: {
      name: (current ? job.signatory?.name : null) ?? job.approverName ?? "",
      role: verified
        ? (job.signatory?.title ?? null)
        : job.lab.technicalManagerTitle,
      placeAndDateText: buildPlaceAndDate(job, m, language),
    },

    provenance: buildProvenance(job),
  };

  if (eccentricity.block) data.eccentricity = eccentricity.block;
  if (repeatability.block) data.repeatability = repeatability.block;

  const secondLanguage = certificateLanguageParts(language).secondary;
  if (m2 && secondLanguage) {
    const inSecond = <T>(
      render: () => T extends PromiseLike<unknown> ? never : T,
    ): T =>
      withFormatLocale(CERTIFICATE_FORMAT_LOCALES[secondLanguage], render);
    const secondTables = buildResultTables(job, m2).built;
    const secondTitles = secondTables.map((entry) => entry.table.title);
    const secondStatements = coverageStatements(
      secondTables,
      m2,
      secondTitles,
      statesEvaluationGuide,
    );
    data.secondary = {
      resultTableTitles: secondTitles,
      uncertaintyStatement: secondStatements.join(" "),
      ...(secondStatements.length > 1
        ? { uncertaintyStatements: secondStatements }
        : {}),
      traceabilityStatementText: inSecond(() =>
        buildVerifiedTraceabilityStatement(job, m2),
      ),
      supersedesText: job.originalJobId
        ? job.amendmentReason
          ? fillMessage(m2.supersedesWithReason, {
              original: job.originalJobId,
              reason: job.amendmentReason,
            })
          : fillMessage(m2.supersedes, { original: job.originalJobId })
        : null,
      placeAndDateText: inSecond(() =>
        buildPlaceAndDate(job, m2, secondLanguage),
      ),
      conformity: inSecond(() => conformityIn(job, m2)),
    };
  }

  return { ok: true, data };
}

function scopeAccreditationLayout(
  job: CertificateJobData,
  options: BuildLayoutDataOptions,
  language: CertificateLanguage,
  m: CertificateMessages,
): {
  outsideRows: ReadonlySet<string>;
  data: Pick<
    CalibrationCertificateData,
    | "accreditationDeclaration"
    | "outsideScopeNote"
    | "prescribedAccreditationStatement"
  >;
} {
  const none = { outsideRows: new Set<string>(), data: {} };
  if (options.accreditationRules !== "scope") return none;
  const seal = options.seal ?? null;
  if (options.accredited !== true) {
    return {
      outsideRows: new Set(),
      data: {
        accreditationDeclaration:
          seal?.verdict === "partly_outside" ? "outside_scope" : "none",
      },
    };
  }
  const rules = accreditationBodyRules(job.lab.accreditationBodyCode);
  const scheme = resolveAccreditationScheme(job.lab);
  const number = accreditationNumberText(job.lab);
  const insideStatement =
    scheme.kind === "text"
      ? bodyStatementFor(rules.insideStatement, language)
      : null;
  const prescribed =
    insideStatement && number
      ? {
          prescribedAccreditationStatement: {
            text: fillBodyStatement(insideStatement.text, {
              number,
              lab: job.lab.name,
            }),
            lang: insideStatement.language,
          },
        }
      : {};
  if (seal?.outsidePointsMarked !== true) {
    return { outsideRows: new Set(), data: prescribed };
  }
  const outsideRows = new Set(
    (seal.scopeEvaluation?.findings ?? []).flatMap((finding) =>
      finding.tableKey != null && finding.rowIndex != null
        ? [outsideRowKey(finding.tableKey, finding.rowIndex)]
        : [],
    ),
  );
  const legend = bodyStatementFor(rules.outsideResultLegend, language);
  const m2 = secondaryCertificateMessages(language);
  const secondLanguage = certificateLanguageParts(language).secondary;
  const legendLines = legend
    ? [{ text: legend.text, lang: legend.language }]
    : [
        { text: m.outsideScopePointsNote },
        ...(m2 && secondLanguage
          ? [{ text: m2.outsideScopePointsNote, lang: secondLanguage }]
          : []),
      ];
  const disclaimer = bodyStatementFor(rules.partlyOutsideDisclaimer, language);
  return {
    outsideRows,
    data: {
      ...prescribed,
      outsideScopeNote: [
        ...legendLines,
        ...(disclaimer
          ? [{ text: disclaimer.text, lang: disclaimer.language }]
          : []),
      ],
    },
  };
}

function bodyMarksLayout(
  job: CertificateJobData,
  options: BuildLayoutDataOptions,
  language: CertificateLanguage,
  m: CertificateMessages,
): {
  block: CalibrationCertificateData["accreditationBlock"];
  labNumber: string | null;
} {
  const none = { block: null, labNumber: null };
  if (options.markRules !== "body_marks" || options.accredited !== true) {
    return none;
  }
  const accreditations = job.lab.accreditations ?? [];
  const first = accreditations[0];
  if (!first) return none;
  const scheme = resolveAccreditationScheme(job.lab);
  const numberOf = (entry: (typeof accreditations)[number]) =>
    accreditationNumberText({
      accreditationBodyCode: entry.bodyCode,
      accreditationBody: entry.bodyName,
      accreditationNumber: entry.number,
    }) ?? entry.number;
  const numbers = accreditations.map(numberOf).filter(Boolean);
  const numbersText = numbers.join(" · ");
  const multiple = numbers.length > 1;
  const templates = markLegendLinesFor(first.bodyCode, language);
  const perAccreditation = templates.filter(
    (line) => line.repeat === "per_accreditation",
  );
  const once = templates.filter((line) => line.repeat === "once");
  const markImage =
    accreditations.find((entry) => entry.markImage)?.markImage ?? null;
  const combinedImage =
    accreditations.find((entry) => entry.combinedMarkImage)
      ?.combinedMarkImage ?? null;
  const m2 = secondaryCertificateMessages(language);
  const numberLabel = m2
    ? `${m.accreditationMarkNumberLabel} / ${m2.accreditationMarkNumberLabel}`
    : m.accreditationMarkNumberLabel;
  const numberLines =
    perAccreditation.length > 0
      ? accreditations.flatMap((entry) =>
          perAccreditation.map((line) => ({
            text: fillMarkLegend(line.text, {
              number: numberOf(entry),
              grantedAt: entry.grantedAt,
            }),
            lang: line.language,
          })),
        )
      : markImage && scheme.kind === "text"
        ? [{ text: `${numberLabel} ${numbersText}` }]
        : [];
  const legend = [
    ...numberLines,
    ...once.map((line) => ({ text: line.text, lang: line.language })),
  ];
  if (!markImage && !combinedImage && legend.length === 0 && !multiple) {
    return none;
  }
  return {
    block: {
      markImageDataUrl: scheme.kind === "text" ? markImage : null,
      combinedMarkImageDataUrl: combinedImage,
      numbersText:
        perAccreditation.length > 0 ? "" : multiple ? numbersText : null,
      legend,
    },
    labNumber: multiple && scheme.kind === "text" ? numbersText : null,
  };
}

function celsiusSymbol(
  language: CertificateLanguage,
  typography: CertificateTypography,
): string {
  return typography === "legacy" && language === DEFAULT_CERTIFICATE_LANGUAGE
    ? "ºC"
    : "°C";
}

function asTrimmedString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatEnvironment(value: unknown, unit: string): string | null {
  const text = formatGroupedUpToDecimalPlaces(value, 1);
  return text === null ? null : `${text} ${unit}`;
}

function buildPlaceAndDate(
  job: CertificateJobData,
  m: CertificateMessages,
  language: CertificateLanguage,
): string | null {
  const date = formatInstant(
    job.approvedAt,
    language === DEFAULT_CERTIFICATE_LANGUAGE
      ? "date-long"
      : "date-long-natural",
    { empty: "", timeZone: certificateTimeZone(job) },
  );
  if (!date) return null;
  const place = [job.lab.city, job.lab.state].filter(Boolean).join("/");
  return place ? fillMessage(m.placeAndDate, { place, date }) : date;
}

type InputBlock<T> = { block: T | null; gaps: CertificateLayoutGap[] };

function declaredBlockTable(
  job: CertificateResultsSource,
  role: "eccentricity" | "repeatability",
) {
  const field = declaredTable(job.methodSnapshot?.dataFields ?? [], role);
  if (!field) return null;
  return {
    field,
    table: { tableKey: field.key, tableLabel: tableLabelOf(job, field.key) },
    rows: tableRowsOf(job, field.key),
  };
}

function recordOf(row: unknown): object {
  return row && typeof row === "object" ? row : {};
}

function buildEccentricity(
  job: CertificateResultsSource,
  indicatorSvg: string | null,
  m: CertificateMessages,
): InputBlock<NonNullable<CalibrationCertificateData["eccentricity"]>> {
  const declared = declaredBlockTable(job, "eccentricity");
  if (!declared) return { block: null, gaps: [] };
  const { field, table, rows } = declared;
  const position = columnWithRole(field, "position");
  const before = readingColumnInPhase(field, "before");
  const after = readingColumnInPhase(field, "after");
  const [only, ...others] = readingColumns(field, null);
  const single = !before && !after && only !== undefined && others.length === 0;
  const gaps: CertificateLayoutGap[] = [];
  if (!position) {
    gaps.push({ gap: "input_role_undeclared", role: "position", ...table });
  }
  if (!before && !after && !single) {
    gaps.push({ gap: "input_role_undeclared", role: "reading", ...table });
  }
  if (!position || gaps.length > 0 || rows.length === 0) {
    return { block: null, gaps };
  }
  const reading = (record: object, column: typeof before) =>
    column ? formatAsRecorded(readAny(record, column.key)) : null;
  const positionOf = (record: object, index: number) =>
    readString(record, position.key) ?? numbered(m.positionFallback, index);
  if (single && only) {
    const difference = reportedDispersion(job, field.key);
    const differences = difference.output
      ? reportedValues(difference.output, recordedResultSource(job.results))
      : [];
    const largest = largestMagnitude(differences);
    const unit = only.unit ?? difference.output?.unit ?? null;
    return {
      block: {
        unit,
        single: true,
        rows: rows.map((row, index) => {
          const record = recordOf(row);
          return {
            position: positionOf(record, index),
            reading: reading(record, only),
            difference: formatAsRecorded(differences[index]),
          };
        }),
        indicatorSvg,
        maxDeviationText:
          largest === null
            ? null
            : `${formatAsRecorded(largest)}${unit ? ` ${unit}` : ""}`,
      },
      gaps,
    };
  }
  return {
    block: {
      unit: (before ?? after)?.unit ?? null,
      rows: rows.map((row, index) => {
        const record = recordOf(row);
        return {
          position: positionOf(record, index),
          before: reading(record, before),
          after: reading(record, after),
        };
      }),
      indicatorSvg,
      maxDeviationText: null,
    },
    gaps,
  };
}

function largestMagnitude(values: ReadonlyArray<string | null>): string | null {
  let largest: ExactDecimal | null = null;
  for (const value of values) {
    const exact = readReportValue(value);
    if (exact === null) continue;
    const magnitude = absoluteDecimal(exact);
    if (largest === null || compareDecimals(magnitude, largest) > 0) {
      largest = magnitude;
    }
  }
  return largest === null ? null : canonicalDecimalText(largest);
}

function reportedDispersion(
  job: CertificateResultsSource,
  tableKey: string,
): { output: ReportedOutput | null; phase: ReportedPhase | null } {
  const set = reportedResultSets({
    formulas: job.methodSnapshot?.formulas ?? [],
    measurementModels: job.methodSnapshot?.measurementModels ?? [],
  }).find((candidate) => {
    const value =
      candidate.tableKey === tableKey && resultValueOutput(candidate);
    return value ? value.includeInCertificate : false;
  });
  return set
    ? { output: resultValueOutput(set), phase: set.phase }
    : { output: null, phase: null };
}

function buildRepeatability(
  job: CertificateResultsSource,
  m: CertificateMessages,
): InputBlock<NonNullable<CalibrationCertificateData["repeatability"]>> {
  const declared = declaredBlockTable(job, "repeatability");
  if (!declared) return { block: null, gaps: [] };
  const { field, table, rows } = declared;
  const dispersion = reportedDispersion(job, field.key);
  const readings = readingColumns(field, dispersion.phase);
  if (readings.length === 0) {
    return {
      block: null,
      gaps: [{ gap: "input_role_undeclared", role: "reading", ...table }],
    };
  }
  if (rows.length === 0) return { block: null, gaps: [] };
  const condition = columnWithRole(field, "condition");
  const dispersionValues = dispersion.output
    ? reportedValues(dispersion.output, recordedResultSource(job.results))
    : [];
  return {
    block: {
      unit: readings[0]?.unit ?? dispersion.output?.unit ?? null,
      rows: rows.map((row, index) => {
        const record = recordOf(row);
        return {
          phase:
            (condition ? readString(record, condition.key) : null) ??
            numbered(m.conditionFallback, index),
          readings: readings.map(
            (column) => formatAsRecorded(readAny(record, column.key)) ?? "",
          ),
          value: formatBlockValue(dispersionValues[index]),
        };
      }),
      note: null,
    },
    gaps: [],
  };
}

function inputBlockGaps(job: CertificateResultsSource): CertificateLayoutGap[] {
  const m = certificateMessages(DEFAULT_CERTIFICATE_LANGUAGE);
  return [
    ...buildEccentricity(job, null, m).gaps,
    ...buildRepeatability(job, m).gaps,
  ];
}

function readAny(record: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(record, key)?.value;
}

function readString(record: object, key: string): string | null {
  const value = readAny(record, key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

const DISPERSION_DECIMALS = 4;
const DISPERSION_SIGNIFICANT_DIGITS = 2;

function formatBlockValue(value: unknown): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const written = Math.max(0, -exact.exponent);
  const significant = isZeroDecimal(exact)
    ? 0
    : DISPERSION_SIGNIFICANT_DIGITS - 1 - leadingDigitExponent(exact);
  return formatAtDecimalPlaces(
    value,
    Math.max(
      Math.min(DISPERSION_DECIMALS, written),
      Math.min(written, significant),
    ),
  );
}
