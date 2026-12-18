import type {
  CertificateLayoutGap,
  CertificateRequiredRole,
} from "@calibra-facil/contracts/certificate-render-failure";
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
  type MethodFormula,
} from "@calibra-facil/certificate-data";
import { convertDecimal } from "@calibra-facil/shared/units";
import {
  canonicalTextOf,
  type CoverageFactorOf,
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
import {
  certificateResultSets,
  rowCoverageOf,
  sameResultSet,
  withStatedCoverage,
  type CertificateResultsSource,
} from "./stated-coverage";
import {
  pointColumnUnitOf,
  recordedResultSource,
  reportedPointLabel,
  reportedValues,
  resultValueOutput,
  type ReportedOutput,
  type ReportedResultSet,
} from "@calibra-facil/shared/measurement-report";

export type LayoutDataResult =
  | { ok: true; data: CalibrationCertificateData }
  | { ok: false; reasons: CertificateLayoutGap[] };

function numbered(template: string, index: number): string {
  return fillMessage(template, { n: index + 1 });
}

function valuesAt(results: Record<string, unknown>, key: string): unknown[] {
  const value = results[key];
  return Array.isArray(value) ? value : [value];
}

function tableKeyOf(formula: MethodFormula): string | null {
  return formula.scope?.kind === "table_row" ? formula.scope.tableKey : null;
}

function isReported(formula: MethodFormula): boolean {
  return formula.reporting?.includeInCertificate !== false;
}

type RowGaps = CertificateLayoutGap[];

function shown(output: ReportedOutput | undefined): ReportedOutput | null {
  return output && output.includeInCertificate ? output : null;
}

function tableFieldOf(job: CertificateResultsSource, tableKey: string) {
  return (job.methodSnapshot.dataFields ?? []).find(
    (field) => field.key === tableKey,
  );
}

function assetResolutionIn(
  job: CertificateResultsSource,
  unit: string | null | undefined,
): number | string | null {
  const specifications = job.assetSnapshot?.specifications ?? {};
  const written = specifications.resolution;
  if (
    (typeof written !== "number" && typeof written !== "string") ||
    readReportValue(written) === null
  ) {
    return null;
  }
  const resolutionUnit =
    typeof specifications.resolutionUnit === "string"
      ? specifications.resolutionUnit
      : job.assetSnapshot?.baseMeasurementUnit;
  if (!unit || !resolutionUnit || resolutionUnit === unit) return written;
  return convertDecimal(written, resolutionUnit, unit, "delta");
}

function resolvePointLabels(
  job: CertificateResultsSource,
  tableKey: string,
  grids: ReadonlyArray<ReportGrid | null>,
  m: CertificateMessages,
): string[] {
  const table = job.data?.[tableKey];
  const rows = Array.isArray(table) ? table : [];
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
  if (coverages.some((coverage) => coverage?.kind !== "probability")) {
    return { kind: "factor" };
  }
  const probabilities = new Set(
    coverages.map((coverage) =>
      coverage?.kind === "probability"
        ? (canonicalTextOf(coverage.probability) ?? "")
        : "",
    ),
  );
  const [first] = coverages;
  return probabilities.size === 1 && first?.kind === "probability"
    ? { kind: "probability", probability: first.probability }
    : { kind: "per_point" };
}

function buildResultTable(
  job: CertificateResultsSource,
  set: ReportedResultSet,
  named: boolean,
  m: CertificateMessages,
  outsideRows: ReadonlySet<string>,
): ResultTableBuild {
  const tableKey = set.tableKey ?? "";
  if (set.ambiguous.length > 0) {
    return { built: null, ambiguous: set.ambiguous, gaps: [] };
  }
  const anchor = resultValueOutput(set);
  if (!anchor) {
    return {
      built: null,
      ambiguous: [],
      gaps: [{ gap: "result_role_undeclared", role: "result_value", tableKey }],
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
    if (rounded === null) {
      gaps.push({
        gap: "result_role_uncomputed",
        role: "result_value",
        tableKey,
        row: index,
      });
    }
    if (!rounded?.uncertainty) {
      gaps.push({
        gap: "result_role_uncomputed",
        role: "expanded_uncertainty",
        tableKey,
        row: index,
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
    coverageRows.push({ coverageFactor, effectiveDegreesOfFreedom });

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
): string[] {
  const sentences = built.map((entry) =>
    buildCoverageStatement({
      rows: entry.coverageRows,
      coverage: entry.coverage,
      messages: m,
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
  const formulas = job.methodSnapshot?.formulas ?? [];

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
    reasons.push({ gap: "no_result_points", tableKey: first?.tableKey ?? "" });
  }

  if (!job.approvedAt) {
    reasons.push({ gap: "missing_approval_date" });
  }
  if (!job.approverName) {
    reasons.push({ gap: "missing_approver" });
  }

  if (reasons.length > 0 || !coverage.ok) return { ok: false, reasons };

  const statements = coverageStatements(
    built.built,
    m,
    tables.map((table) => table.title),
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

  const accredited =
    options.accredited ??
    isAccreditationSealEligible({
      lab: job.lab,
      methodAccreditedScope: job.methodSnapshot?.accreditedScope,
      scopeOverrideJustification: job.scopeOverrideJustification,
      atDate: new Date(),
    });

  const current = options.contentRules === "current";
  const verified =
    current ||
    options.firstIssuance === true ||
    language !== DEFAULT_CERTIFICATE_LANGUAGE;
  const calibratingBody = current ? (job.calibratingBody ?? null) : null;
  const brazilianLab = calibratingBody
    ? printsAsBrazil(bodyCountry(calibratingBody, job))
    : printsAsBrazil(job.lab.country);

  const m2 = secondaryCertificateMessages(language, textRevision);
  const indicatorSvg = renderEccentricityIndicatorSvgMarkup(
    certificateImageContextFromJob(job),
    job.data ?? {},
    {
      label: m.eccentricityDiagramLabel,
      ...(m2 ? { secondaryLabel: m2.eccentricityDiagramLabel } : {}),
    },
  );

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
    conformity: null,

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

  const eccentricity = buildEccentricity(job, formulas, indicatorSvg, m);
  if (eccentricity) data.eccentricity = eccentricity;
  const repeatability = buildRepeatability(job, formulas, m);
  if (repeatability) data.repeatability = repeatability;

  const secondLanguage = certificateLanguageParts(language).secondary;
  if (m2 && secondLanguage) {
    const inSecond = <T>(
      render: () => T extends PromiseLike<unknown> ? never : T,
    ): T =>
      withFormatLocale(CERTIFICATE_FORMAT_LOCALES[secondLanguage], render);
    const secondTables = buildResultTables(job, m2).built;
    const secondTitles = secondTables.map((entry) => entry.table.title);
    const secondStatements = coverageStatements(secondTables, m2, secondTitles);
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

function buildEccentricity(
  job: CertificateJobData,
  formulas: MethodFormula[],
  indicatorSvg: string | null,
  m: CertificateMessages,
): CalibrationCertificateData["eccentricity"] {
  const tableKey = resolveBlockTableKey(job, formulas, "posicao");
  if (!tableKey) return null;

  const table = job.data?.[tableKey];
  const inputRows = Array.isArray(table) ? table : [];
  if (inputRows.length === 0) return null;

  const unit = blockUnit(formulas, tableKey);
  const rows = inputRows.map((row, index) => {
    const record = row && typeof row === "object" ? row : {};
    return {
      position:
        readString(record, "posicao") ?? numbered(m.positionFallback, index),
      before: formatBlockValue(readAny(record, "antes")),
      after: formatBlockValue(readAny(record, "apos")),
    };
  });

  return { unit, rows, indicatorSvg, maxDeviationText: null };
}

function buildRepeatability(
  job: CertificateJobData,
  formulas: MethodFormula[],
  m: CertificateMessages,
): CalibrationCertificateData["repeatability"] {
  const tableKey = resolveBlockTableKey(job, formulas, "condicao");
  if (!tableKey) return null;

  const table = job.data?.[tableKey];
  const inputRows = Array.isArray(table) ? table : [];
  if (inputRows.length === 0) return null;

  const unit = blockUnit(formulas, tableKey);
  const dispersion = formulas.find(
    (formula) =>
      isReported(formula) &&
      tableKeyOf(formula) === tableKey &&
      formula.reporting?.role === "primary_result",
  );
  const dispersionValues = dispersion
    ? valuesAt(job.results ?? {}, dispersion.outputKey)
    : [];

  const rows = inputRows.map((row, index) => {
    const record = row && typeof row === "object" ? row : {};
    const readings: string[] = [];
    for (let reading = 1; ; reading += 1) {
      const value = readAny(record, `leitura_${reading}`);
      if (value === undefined) break;
      readings.push(formatBlockValue(value) ?? "");
    }
    return {
      phase:
        readString(record, "condicao") ?? numbered(m.conditionFallback, index),
      readings,
      value: formatBlockValue(dispersionValues[index]),
    };
  });

  return { unit, rows, note: null };
}

function resolveBlockTableKey(
  job: CertificateJobData,
  formulas: MethodFormula[],
  markerColumn: string,
): string | null {
  const resultTables = new Set(
    certificateResultSets(job).map((set) => set.tableKey),
  );
  const candidates = new Set(
    formulas
      .map(tableKeyOf)
      .filter((key): key is string => key !== null && !resultTables.has(key)),
  );

  for (const key of candidates) {
    const table = job.data?.[key];
    const first = Array.isArray(table) ? table[0] : null;
    if (first && typeof first === "object" && markerColumn in first) {
      return key;
    }
  }
  return null;
}

function blockUnit(formulas: MethodFormula[], tableKey: string): string | null {
  for (const formula of formulas) {
    if (tableKeyOf(formula) === tableKey && formula.unit) return formula.unit;
  }
  return null;
}

function readAny(record: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(record, key)?.value;
}

function readString(record: object, key: string): string | null {
  const value = readAny(record, key);
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function formatBlockValue(value: unknown): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  return formatAtDecimalPlaces(
    value,
    Math.min(4, Math.max(0, -exact.exponent)),
  );
}
