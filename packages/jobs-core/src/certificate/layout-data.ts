import {
  calibratingBodyAddressText,
  certificateCustomerIdentifier,
  certificateLabIdentifiers,
  foreignSchemeLabel,
  normalizedDocumentCountry,
  postalAddressFromRecord,
  postalAddressText,
  printsAsBrazil,
  formatDecimalPtBr,
  fractionDigitsOf,
  renderEccentricityIndicatorSvgMarkup,
  roundMeasurementForReport,
  certificateImageContextFromJob,
  type CertificateAccreditationRules,
  type CertificateContentRules,
  type CertificateJobData,
  type CertificateMarkRules,
  type CertificateTypography,
  type MethodFormula,
} from "@calibra-facil/certificate-data";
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
  formatNumber,
  withFormatLocale,
} from "@calibra-facil/shared/format";
import {
  certificateMessages,
  fillMessage,
  secondaryCertificateMessages,
  type CalibrationCertificateData,
  type CertificateMessages,
  type CertificateResultRow,
  type CertificateResultTable,
  type CertificateStandard,
} from "@calibra-facil/documents";
import {
  formatCoverageFactorValue,
  formatEffectiveDegreesOfFreedom,
  formatNominalPoint,
  formatOnReportGrid,
  reportGrid,
  type ReportGrid,
} from "@calibra-facil/shared/measurement-report";
import { convertUnitValue } from "@calibra-facil/shared/units";
import { certificateVerificationUrl } from "@calibra-facil/shared/public-urls";
import { formatCnpj } from "@calibra-facil/shared/cnpj";
import type { PaperSize } from "@calibra-facil/shared/paper-size";
import {
  buildCoverageStatement,
  frozenCoverageProbability,
} from "./coverage-statement";

export type LayoutDataResult =
  | { ok: true; data: CalibrationCertificateData }
  | { ok: false; reasons: string[] };

type Phase = "before" | "after";

function resultsTableTitle(
  phase: Phase | null,
  m: CertificateMessages,
): string {
  if (phase === "before") return m.resultsTableBefore;
  if (phase === "after") return m.resultsTableAfter;
  return m.resultsTableSingle;
}

function numbered(template: string, index: number): string {
  return fillMessage(template, { n: index + 1 });
}

function toNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function valuesAt(results: Record<string, unknown>, key: string): unknown[] {
  const value = results[key];
  return Array.isArray(value) ? value : [value];
}

function isRowScoped(formula: MethodFormula): boolean {
  return formula.scope?.kind === "table_row";
}

function tableKeyOf(formula: MethodFormula): string | null {
  return formula.scope?.kind === "table_row" ? formula.scope.tableKey : null;
}

function phaseOf(formula: MethodFormula): Phase | null {
  const phase = formula.reporting?.phase;
  return phase === "before" || phase === "after" ? phase : null;
}

function isReported(formula: MethodFormula): boolean {
  return formula.reporting?.includeInCertificate !== false;
}

function resolveResultsTableKey(formulas: MethodFormula[]): string | null {
  for (const formula of formulas) {
    if (
      isReported(formula) &&
      formula.reporting?.role === "expanded_uncertainty" &&
      formula.reporting?.group === "calibration_result" &&
      isRowScoped(formula)
    ) {
      return tableKeyOf(formula);
    }
  }
  return null;
}

type ColumnSet = {
  ambiguous: string[];
  error: MethodFormula | null;
  indication: MethodFormula | null;
  referenceValue: MethodFormula | null;
  uncertainty: MethodFormula | null;
  coverageFactor: MethodFormula | null;
  effectiveDof: MethodFormula | null;
};

function emptyColumns(): ColumnSet {
  return {
    ambiguous: [],
    error: null,
    indication: null,
    referenceValue: null,
    uncertainty: null,
    coverageFactor: null,
    effectiveDof: null,
  };
}

function collectColumns(
  formulas: MethodFormula[],
  tableKey: string,
  phase: Phase | null,
): ColumnSet {
  const columns = emptyColumns();

  for (const formula of formulas) {
    if (!isReported(formula)) continue;
    if (tableKeyOf(formula) !== tableKey) continue;
    if (phaseOf(formula) !== phase) continue;

    const claim = (
      key: keyof Omit<ColumnSet, "ambiguous">,
      candidate: MethodFormula,
    ) => {
      const existing = columns[key];
      if (existing) {
        columns.ambiguous.push(
          `${existing.outputKey} + ${candidate.outputKey}`,
        );
        return;
      }
      columns[key] = candidate;
    };

    switch (formula.reporting?.role) {
      case "primary_result":
        claim("error", formula);
        break;
      case "mean_indication":
        claim("indication", formula);
        break;
      case "reference_value":
        claim("referenceValue", formula);
        break;
      case "expanded_uncertainty":
        if (formula.reporting.group === "calibration_result") {
          claim("uncertainty", formula);
        }
        break;
      case "coverage_factor":
        claim("coverageFactor", formula);
        break;
      default:
        break;
    }
  }

  return columns;
}

function resolveEffectiveDofKey(
  formulas: MethodFormula[],
  coverageFactor: MethodFormula | null,
): string | null {
  if (!coverageFactor) return null;
  const dependencies = coverageFactor.expression ?? "";
  for (const formula of formulas) {
    if (formula.reporting?.role !== "auxiliary") continue;
    if (tableKeyOf(formula) !== tableKeyOf(coverageFactor)) continue;
    if (phaseOf(formula) !== phaseOf(coverageFactor)) continue;
    const pattern = new RegExp(`\\b${escapeRegExp(formula.outputKey)}\\b`);
    if (pattern.test(dependencies)) return formula.outputKey;
  }
  return null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatEffectiveDof(value: unknown): string | null {
  return formatEffectiveDegreesOfFreedom(value);
}

function formatCoverageFactor(value: unknown): string | null {
  return formatCoverageFactorValue(toNumber(value));
}

function tableColumnsOf(job: CertificateJobData, tableKey: string) {
  return (
    (job.methodSnapshot.dataFields ?? []).find(
      (field) => field.key === tableKey,
    )?.columns ?? []
  );
}

function assetResolutionIn(
  job: CertificateJobData,
  unit: string | null | undefined,
): number | null {
  const specifications = job.assetSnapshot?.specifications ?? {};
  const resolution = toNumber(specifications.resolution);
  if (resolution === null) return null;
  const resolutionUnit =
    typeof specifications.resolutionUnit === "string"
      ? specifications.resolutionUnit
      : job.assetSnapshot?.baseMeasurementUnit;
  if (!unit || !resolutionUnit || resolutionUnit === unit) return resolution;
  return convertUnitValue(resolution, resolutionUnit, unit);
}

function resolvePointLabels(
  job: CertificateJobData,
  tableKey: string,
  unit: string | null,
  grids: ReadonlyArray<ReportGrid | null>,
  m: CertificateMessages,
): string[] {
  const table = job.data?.[tableKey];
  const rows = Array.isArray(table) ? table : [];
  const columns = tableColumnsOf(job, tableKey);
  const reference = columns.find(
    (column) => column.quantityKind === "reference",
  );
  const resolutionColumn = columns.find(
    (column) => column.quantityKind === "resolution",
  );
  const assetResolution = assetResolutionIn(job, reference?.unit);

  return grids.map((grid, index) => {
    const row = rows[index];
    if (reference && row && typeof row === "object") {
      const parsed = toNumber(readAny(row, reference.key));
      const resolution =
        (resolutionColumn
          ? toNumber(readAny(row, resolutionColumn.key))
          : null) ?? assetResolution;
      const formatted = formatNominalPoint(parsed, { resolution, grid });
      if (formatted !== null) {
        return unit ? `${formatted} ${unit}` : formatted;
      }
    }
    return numbered(m.pointFallback, index);
  });
}

function buildResultTable(
  job: CertificateJobData,
  formulas: MethodFormula[],
  tableKey: string,
  phase: Phase | null,
  m: CertificateMessages,
  outsideRows: ReadonlySet<string>,
): { table: CertificateResultTable | null; ambiguous: string[] } {
  const columns = collectColumns(formulas, tableKey, phase);
  if (columns.ambiguous.length > 0) {
    return { table: null, ambiguous: columns.ambiguous };
  }
  if (!columns.error && !columns.indication) {
    return { table: null, ambiguous: [] };
  }

  const results = job.results ?? {};
  const anchor = columns.error ?? columns.indication;
  if (!anchor) return { table: null, ambiguous: [] };

  const errorValues = columns.error
    ? valuesAt(results, columns.error.outputKey)
    : [];
  const indicationValues = columns.indication
    ? valuesAt(results, columns.indication.outputKey)
    : [];
  const referenceValues = columns.referenceValue
    ? valuesAt(results, columns.referenceValue.outputKey)
    : [];
  const uncertaintyValues = columns.uncertainty
    ? valuesAt(results, columns.uncertainty.outputKey)
    : [];
  const coverageValues = columns.coverageFactor
    ? valuesAt(results, columns.coverageFactor.outputKey)
    : [];
  const dofKey = resolveEffectiveDofKey(formulas, columns.coverageFactor);
  const dofValues = dofKey ? valuesAt(results, dofKey) : [];

  const rowCount = Math.max(
    errorValues.length,
    indicationValues.length,
    referenceValues.length,
  );
  if (rowCount === 0) return { table: null, ambiguous: [] };

  const unit = anchor.unit ?? null;
  const grids = Array.from({ length: rowCount }, (_, index) =>
    reportGrid(toNumber(uncertaintyValues[index])),
  );
  const points = resolvePointLabels(job, tableKey, unit, grids, m);

  const rows: CertificateResultRow[] = [];
  for (let index = 0; index < rowCount; index += 1) {
    const uncertainty = toNumber(uncertaintyValues[index]);
    const grid = grids[index] ?? null;
    const rounded = roundMeasurementForReport(
      toNumber(errorValues[index]) ?? toNumber(indicationValues[index]),
      uncertainty,
    );

    rows.push({
      point: points[index] ?? numbered(m.pointFallback, index),
      referenceValue: formatOnReportGrid(
        toNumber(referenceValues[index]),
        grid,
      ),
      indication: formatOnReportGrid(toNumber(indicationValues[index]), grid),
      error: formatOnReportGrid(toNumber(errorValues[index]), grid),
      expandedUncertainty: rounded?.uncertainty ?? null,
      coverageFactor: formatCoverageFactor(coverageValues[index]),
      effectiveDegreesOfFreedom: formatEffectiveDof(dofValues[index]),
      ...(outsideRows.has(outsideRowKey(tableKey, index))
        ? { outsideScope: true }
        : {}),
    });
  }

  return {
    table: {
      title: resultsTableTitle(phase, m),
      unit,
      rows,
    },
    ambiguous: [],
  };
}

function outsideRowKey(tableKey: string, rowIndex: number): string {
  return `${tableKey}#${rowIndex}`;
}

function buildResultTables(
  job: CertificateJobData,
  formulas: MethodFormula[],
  tableKey: string,
  m: CertificateMessages,
  outsideRows: ReadonlySet<string> = new Set(),
): { tables: CertificateResultTable[]; ambiguous: string[] } {
  const declaredPhases = new Set(
    formulas
      .filter((formula) => tableKeyOf(formula) === tableKey)
      .map(phaseOf)
      .filter((phase): phase is Phase => phase !== null),
  );

  if (declaredPhases.size === 0) {
    const single = buildResultTable(
      job,
      formulas,
      tableKey,
      null,
      m,
      outsideRows,
    );
    return {
      tables: single.table ? [single.table] : [],
      ambiguous: single.ambiguous,
    };
  }

  const tables: CertificateResultTable[] = [];
  const ambiguous: string[] = [];
  for (const phase of ["before", "after"] satisfies Phase[]) {
    if (!declaredPhases.has(phase)) continue;
    const built = buildResultTable(
      job,
      formulas,
      tableKey,
      phase,
      m,
      outsideRows,
    );
    if (built.table) tables.push(built.table);
    ambiguous.push(...built.ambiguous);
  }
  return { tables, ambiguous };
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

function buildUncertaintyStatement(tables: CertificateResultTable[]): string {
  const factors = new Set(
    tables.flatMap((table) =>
      table.rows
        .map((row) => row.coverageFactor)
        .filter((value): value is string => Boolean(value)),
    ),
  );
  const uniform = factors.size === 1 ? [...factors][0] : null;

  const base =
    "A incerteza de medição relatada é a incerteza expandida, obtida " +
    "multiplicando-se a incerteza padrão combinada pelo fator de abrangência k";

  const tail = uniform
    ? ` = ${uniform}, que para uma distribuição t com os graus de liberdade ` +
      "efetivos indicados corresponde a uma probabilidade de abrangência de " +
      "aproximadamente 95 %."
    : ", indicado para cada ponto na tabela de resultados, correspondendo a " +
      "uma probabilidade de abrangência de aproximadamente 95 %.";

  return `${base}${tail}`;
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
  markRules?: CertificateMarkRules;
  paper?: PaperSize;
  language?: CertificateLanguage;
  firstIssuance?: boolean;
};

function buildProvenance(
  job: CertificateJobData,
): CalibrationCertificateData["provenance"] {
  const compiled = job.results?.__compiledExecution;
  const resultFingerprint =
    compiled && typeof compiled === "object" && !Array.isArray(compiled)
      ? asTrimmedString(
          Object.getOwnPropertyDescriptor(compiled, "resultFingerprint")?.value,
        )
      : null;

  const engineVersion = job.methodSnapshot?.engineVersion ?? null;
  const methodFingerprint = job.methodSnapshot?.methodFingerprint ?? null;
  if (!engineVersion && !methodFingerprint && !resultFingerprint) return null;
  return { engineVersion, methodFingerprint, resultFingerprint };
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
  const m = certificateMessages(language);
  const reasons: string[] = [];
  const formulas = job.methodSnapshot?.formulas ?? [];

  const tableKey = resolveResultsTableKey(formulas);
  if (!tableKey) {
    reasons.push(
      "O método não declara nenhuma fórmula com role 'expanded_uncertainty' " +
        "no grupo 'calibration_result' sobre uma tabela de pontos, então não " +
        "há tabela de resultados a montar.",
    );
  }

  const accreditation = scopeAccreditationLayout(job, options, language, m);
  const built = tableKey
    ? buildResultTables(job, formulas, tableKey, m, accreditation.outsideRows)
    : { tables: [], ambiguous: [] };
  const tables = built.tables;
  if (built.ambiguous.length > 0) {
    reasons.push(
      "O método declara mais de uma fórmula para a mesma coluna na mesma fase " +
        `(${built.ambiguous.join("; ")}), então não é possível saber qual é ` +
        "qual. Reexecute o job para congelar um snapshot do método atualizado.",
    );
  }
  if (tableKey && tables.length === 0 && built.ambiguous.length === 0) {
    reasons.push(
      "Nenhum ponto de resultado foi encontrado para a tabela declarada " +
        `'${tableKey}'.`,
    );
  }

  if (!job.approvedAt) {
    reasons.push(
      "O job não tem data de aprovação, que o certificado traz como data de emissão.",
    );
  }
  if (!job.approverName) {
    reasons.push(
      "O job não tem aprovador, que o certificado identifica como quem o autoriza.",
    );
  }

  if (reasons.length > 0) return { ok: false, reasons };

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
      reasons: ["Datas de calibração ou emissão inválidas."],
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

  const m2 = secondaryCertificateMessages(language);
  const indicatorSvg = renderEccentricityIndicatorSvgMarkup(
    certificateImageContextFromJob(job),
    job.data ?? {},
    {
      label: m.eccentricityDiagramLabel,
      ...(m2 ? { secondaryLabel: m2.eccentricityDiagramLabel } : {}),
    },
  );

  const marks = bodyMarksLayout(job, options, language, m);

  const data: CalibrationCertificateData = {
    ...(language === DEFAULT_CERTIFICATE_LANGUAGE ? {} : { language }),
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
    uncertaintyStatement: verified
      ? buildCoverageStatement({
          rows: tables.flatMap((table) => table.rows),
          probability: frozenCoverageProbability(job.results),
          messages: m,
        })
      : buildUncertaintyStatement(tables),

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
  if (m2 && secondLanguage && tableKey) {
    const inSecond = <T>(
      render: () => T extends PromiseLike<unknown> ? never : T,
    ): T =>
      withFormatLocale(CERTIFICATE_FORMAT_LOCALES[secondLanguage], render);
    data.secondary = {
      resultTableTitles: buildResultTables(
        job,
        formulas,
        tableKey,
        m2,
      ).tables.map((table) => table.title),
      uncertaintyStatement: buildCoverageStatement({
        rows: tables.flatMap((table) => table.rows),
        probability: frozenCoverageProbability(job.results),
        messages: m2,
      }),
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
  const parsed = toNumber(value);
  if (parsed === null) return null;
  return `${formatNumber(parsed, { maxDecimals: 1 })} ${unit}`;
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
  const resultsTable = resolveResultsTableKey(formulas);
  const candidates = new Set(
    formulas
      .map(tableKeyOf)
      .filter((key): key is string => key !== null && key !== resultsTable),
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
  const parsed = toNumber(value);
  if (parsed === null) return null;
  return formatDecimalPtBr(parsed, Math.min(4, fractionDigitsOf(parsed)));
}
