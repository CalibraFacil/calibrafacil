import { uiText, uiTextOptions } from "./ui-text.js";
import {
  pointColumnKeyOf,
  preferredResultSet,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  type ReportedMethodLike,
  type ReportedResultSet,
  type ReportedResultSource,
} from "./measurement-report";
import { isLabDayWithinBounds } from "./accreditation";
import {
  convertDecimal,
  parseNumericValue,
  type ConversionMode,
} from "./units/convert";
import {
  canonicalUnitFor,
  unitKind,
  type QuantityKind,
} from "./units/registry";
import {
  absoluteDecimal,
  addDecimals,
  canonicalDecimalText,
  compareDecimals,
  decimalOfRational,
  divideRationals,
  ENGINE_WORKING_PRECISION,
  multiplyDecimals,
  multiplyRationals,
  rationalOfDecimal,
  REPORT_ROUNDING,
  roundToSignificantDigits as roundToSignificantDigitsExact,
  signOfDecimal,
  toExactDecimal,
  type ExactDecimal,
} from "./decimal";

export type CmcExpressionType = "fixed" | "linear";

export const QUANTITY_KIND_OPTIONS_PT: ReadonlyArray<{
  value: QuantityKind;
  label: string;
}> = uiTextOptions<{ value: QuantityKind; label: string }>([
  { value: "mass", label: uiText("Massa") },
  { value: "length", label: uiText("Comprimento") },
  { value: "temperature", label: uiText("Temperatura") },
  { value: "pressure", label: uiText("Pressão") },
  { value: "volume", label: uiText("Volume") },
  { value: "time", label: uiText("Tempo") },
  { value: "torque", label: uiText("Torque") },
  { value: "humidity", label: uiText("Umidade") },
  { value: "force", label: uiText("Força") },
  { value: "voltage", label: uiText("Tensão elétrica") },
  { value: "current", label: uiText("Corrente elétrica") },
  { value: "resistance", label: uiText("Resistência elétrica") },
  { value: "frequency", label: uiText("Frequência") },
]);

export function quantityKindLabelPt(kind: string): string {
  return (
    QUANTITY_KIND_OPTIONS_PT.find((option) => option.value === kind)?.label ??
    kind
  );
}

export type AccreditedScopeLineLike = {
  id?: number | null;
  quantityKind: string;
  rangeMin: number;
  rangeMax: number;
  rangeUnit: string;
  cmcType: string;
  cmcA: number;
  cmcB?: number | null;
  cmcUnit: string;
  coverageFactor?: number | null;
  validFrom?: Date | string | null;
  validUntil?: Date | string | null;
  assetTypeId?: number | null;
  methodRootIds?: readonly number[] | null;
};

export type ScopeService = {
  assetTypeId?: number | null;
  methodRootId?: number | null;
};

export function scopeLineCoversService(
  line: Pick<AccreditedScopeLineLike, "assetTypeId" | "methodRootIds">,
  service: ScopeService | null | undefined,
): boolean {
  if (line.assetTypeId != null && line.assetTypeId !== service?.assetTypeId) {
    return false;
  }
  if (line.methodRootIds == null) return true;
  const methodRootId = service?.methodRootId;
  return methodRootId != null && line.methodRootIds.includes(methodRootId);
}

type DecimalLike = number | string;

export type ScopeEvaluationPoint = {
  value: DecimalLike;
  unit: string;
  expandedUncertainty: DecimalLike | null;
  uncertaintyUnit: string;
  coverageFactor?: DecimalLike | null;
  tableKey?: string | null;
  rowIndex?: number | null;
};

export type ScopeComplianceStatus =
  | "PASS"
  | "OUT_OF_SCOPE"
  | "U_BELOW_CMC"
  | "PARTIALLY_EVALUATED"
  | "NOT_EVALUATED"
  | "NO_SCOPE_LINES";

export type ScopeComplianceFinding = {
  kind: "out_of_scope" | "u_below_cmc" | "not_evaluated";
  pointValue: number;
  pointUnit: string;
  reportedU: number | null;
  cmcValue: number | null;
  cmcUnit: string | null;
  scopeLineId: number | null;
  message: string;
  tableKey?: string | null;
  rowIndex?: number | null;
};

export type ScopeComplianceResult = {
  status: ScopeComplianceStatus;
  findings: ScopeComplianceFinding[];
  pointsEvaluated: number;
  pointsTotal: number;
};

function isScopeLineActive(
  line: AccreditedScopeLineLike,
  atDate: Date,
  timeZone: string | undefined,
) {
  return isLabDayWithinBounds(
    line.validFrom,
    line.validUntil,
    atDate,
    timeZone,
  );
}

export function roundToSignificantDigits(
  value: number,
  digits: number,
): number {
  if (!Number.isFinite(value) || value === 0) return value;
  const magnitude = Math.floor(Math.log10(Math.abs(value)));
  const factor = 10 ** (digits - 1 - magnitude);
  return Math.round(value * factor) / factor;
}

function convertedExact(
  value: ExactDecimal,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): ExactDecimal | null {
  return toExactDecimal(
    convertDecimal(canonicalDecimalText(value), fromUnit, toUnit, mode),
  );
}

const TWO: ExactDecimal = { negative: false, coefficient: 2n, exponent: 0 };

const REPORTED_UNCERTAINTY_DIGITS = 2;

function cmcAtPoint(
  line: AccreditedScopeLineLike,
  valueInRangeUnit: ExactDecimal,
): ExactDecimal | null {
  const a = toExactDecimal(line.cmcA);
  if (a === null) return null;
  if (line.cmcType !== "linear") return a;
  const b = toExactDecimal(line.cmcB ?? 0);
  if (b === null) return null;
  return addDecimals(a, multiplyDecimals(b, absoluteDecimal(valueInRangeUnit)));
}

function positiveOr(
  value: DecimalLike | null | undefined,
): ExactDecimal | null {
  const exact = toExactDecimal(value);
  return exact !== null && signOfDecimal(exact) > 0 ? exact : null;
}

function withinRange(
  value: ExactDecimal,
  min: ExactDecimal,
  max: ExactDecimal,
): boolean {
  return compareDecimals(value, min) >= 0 && compareDecimals(value, max) <= 0;
}

function atCoverageFactorTwo(
  uncertainty: ExactDecimal,
  coverageFactor: ExactDecimal,
): ExactDecimal {
  const atTwo = decimalOfRational(
    divideRationals(
      multiplyRationals(rationalOfDecimal(uncertainty), rationalOfDecimal(TWO)),
      rationalOfDecimal(coverageFactor),
    ),
    ENGINE_WORKING_PRECISION,
  );
  return roundToSignificantDigitsExact(
    atTwo,
    REPORTED_UNCERTAINTY_DIGITS,
    REPORT_ROUNDING,
  );
}

function numberOf(value: ExactDecimal): number {
  return Number(canonicalDecimalText(value));
}

function pointLocation(point: ScopeEvaluationPoint): {
  tableKey?: string | null;
  rowIndex?: number | null;
} {
  return point.tableKey != null && point.rowIndex != null
    ? { tableKey: point.tableKey, rowIndex: point.rowIndex }
    : {};
}

type ScopeComplianceInput = {
  scopeLines: readonly AccreditedScopeLineLike[];
  points: readonly ScopeEvaluationPoint[];
  atDate?: Date;
  timeZone?: string;
  service?: ScopeService | null;
};

export function evaluateScopeCompliance(
  input: ScopeComplianceInput,
): ScopeComplianceResult {
  return evaluateScopeComplianceWithLines(input).result;
}

export function evaluateScopeComplianceWithLines(input: ScopeComplianceInput): {
  result: ScopeComplianceResult;
  matchedScopeLineIds: number[];
} {
  const matchedScopeLineIds = new Set<number>();
  const atDate = input.atDate ?? /* @__PURE__ */ new Date();
  const activeLines = input.scopeLines.filter(
    (line) =>
      isScopeLineActive(line, atDate, input.timeZone) &&
      (input.service === undefined ||
        scopeLineCoversService(line, input.service)),
  );

  const findings: ScopeComplianceFinding[] = [];
  let pointsEvaluated = 0;

  for (const point of input.points) {
    const pointKind = unitKind(point.unit);
    const pointValue = toExactDecimal(point.value);
    const pointNumber = Number(point.value);

    const matching = activeLines.flatMap((line) => {
      if (pointKind === null || line.quantityKind !== pointKind) return [];
      if (pointValue === null) return [];
      const valueInRangeUnit = convertedExact(
        pointValue,
        point.unit,
        line.rangeUnit,
        "absolute",
      );
      const min = toExactDecimal(line.rangeMin);
      const max = toExactDecimal(line.rangeMax);
      if (valueInRangeUnit === null || min === null || max === null) return [];
      if (!withinRange(valueInRangeUnit, min, max)) return [];
      return [{ line, valueInRangeUnit }];
    });

    if (matching.length === 0) {
      findings.push({
        kind: "out_of_scope",
        pointValue: pointNumber,
        pointUnit: point.unit,
        reportedU: null,
        cmcValue: null,
        cmcUnit: null,
        scopeLineId: null,
        message: `Ponto ${point.value} ${point.unit} fora do escopo da acreditação (nenhuma linha do escopo cobre este ponto).`,
        ...pointLocation(point),
      });
      continue;
    }

    const reportedExpandedUncertainty = toExactDecimal(
      point.expandedUncertainty,
    );
    if (reportedExpandedUncertainty === null) {
      findings.push({
        kind: "not_evaluated",
        pointValue: pointNumber,
        pointUnit: point.unit,
        reportedU: null,
        cmcValue: null,
        cmcUnit: null,
        scopeLineId: null,
        message: `Ponto ${point.value} ${point.unit} sem incerteza expandida reportada (sem incerteza): não pôde ser comparado ao escopo. Verifique manualmente.`,
        ...pointLocation(point),
      });
      continue;
    }

    let best: {
      line: AccreditedScopeLineLike;
      cmcTimesLineFactor: ExactDecimal;
      lineFactor: ExactDecimal;
      reportedU: ExactDecimal;
    } | null = null;
    let passed = false;

    for (const { line, valueInRangeUnit } of matching) {
      const lineFactor = positiveOr(line.coverageFactor) ?? TWO;
      const cmcAtLine = cmcAtPoint(line, valueInRangeUnit);
      const uInCmcUnit = convertedExact(
        reportedExpandedUncertainty,
        point.uncertaintyUnit,
        line.cmcUnit,
        "delta",
      );
      if (uInCmcUnit === null || cmcAtLine === null) {
        continue;
      }
      const pointFactor = positiveOr(point.coverageFactor) ?? TWO;
      const reportedU = atCoverageFactorTwo(uInCmcUnit, pointFactor);
      const cmcTimesLineFactor = multiplyDecimals(cmcAtLine, TWO);
      const candidate = { line, cmcTimesLineFactor, lineFactor, reportedU };
      if (
        best === null ||
        compareDecimals(
          multiplyDecimals(cmcTimesLineFactor, best.lineFactor),
          multiplyDecimals(best.cmcTimesLineFactor, lineFactor),
        ) < 0
      ) {
        best = candidate;
      }
      if (
        compareDecimals(
          multiplyDecimals(reportedU, lineFactor),
          cmcTimesLineFactor,
        ) >= 0
      ) {
        passed = true;
        if (line.id != null) matchedScopeLineIds.add(line.id);
        break;
      }
    }

    if (best === null) {
      findings.push({
        kind: "not_evaluated",
        pointValue: pointNumber,
        pointUnit: point.unit,
        reportedU: null,
        cmcValue: null,
        cmcUnit: null,
        scopeLineId: null,
        message: `Ponto ${point.value} ${point.unit} não pôde ser comparado ao escopo (incerteza em unidade incompatível com a CMC da linha). Verifique manualmente.`,
        ...pointLocation(point),
      });
      continue;
    }

    pointsEvaluated += 1;
    if (!passed) {
      const cmc = decimalOfRational(
        divideRationals(
          rationalOfDecimal(best.cmcTimesLineFactor),
          rationalOfDecimal(best.lineFactor),
        ),
        { significantDigits: 12, rule: "half-even" },
      );
      const reportedU = numberOf(best.reportedU);
      const cmcValue = numberOf(cmc);
      findings.push({
        kind: "u_below_cmc",
        pointValue: pointNumber,
        pointUnit: point.unit,
        reportedU,
        cmcValue,
        cmcUnit: best.line.cmcUnit,
        scopeLineId: best.line.id ?? null,
        message: `Incerteza reportada (${reportedU} ${best.line.cmcUnit}, k=2) menor que a CMC acreditada (${cmcValue} ${best.line.cmcUnit}) no ponto ${point.value} ${point.unit}: fora do escopo da acreditação.`,
        ...pointLocation(point),
      });
    }
  }

  const hasOutOfScope = findings.some((f) => f.kind === "out_of_scope");
  const hasBelowCmc = findings.some((f) => f.kind === "u_below_cmc");
  const hasNotEvaluated = findings.some((f) => f.kind === "not_evaluated");

  const status: ScopeComplianceStatus = hasOutOfScope
    ? "OUT_OF_SCOPE"
    : hasBelowCmc
      ? "U_BELOW_CMC"
      : pointsEvaluated === 0
        ? "NOT_EVALUATED"
        : hasNotEvaluated
          ? "PARTIALLY_EVALUATED"
          : "PASS";

  return {
    result: {
      status,
      findings,
      pointsEvaluated,
      pointsTotal: input.points.length,
    },
    matchedScopeLineIds: [...matchedScopeLineIds].sort((a, b) => a - b),
  };
}

export type ScopeDataFieldLike = {
  key: string;
  type?: string;
  unit?: string | null;
  columns?:
    | readonly {
        key: string;
        unit?: string | null;
        type?: string;
        quantityKind?: string | null;
      }[]
    | null;
  weighingRangeResolver?: {
    pointColumn?: string | null;
    pointUnit?: string | null;
  } | null;
};

function storedUnitFor(
  declaredUnit: string | null | undefined,
  assetBaseUnit: string | null | undefined,
): string | null {
  const declared = declaredUnit ?? assetBaseUnit ?? null;
  if (declared == null) return null;
  const kind = unitKind(declared);
  const baseKind = unitKind(assetBaseUnit);
  if (kind !== null && baseKind !== null && kind === baseKind) {
    return canonicalUnitFor(kind);
  }
  return declared;
}

export function extractScopeEvaluationPoints(input: {
  data: Record<string, unknown> | null | undefined;
  results: Record<string, unknown> | null | undefined;
  method: ReportedMethodLike;
  dataFields: readonly ScopeDataFieldLike[];
  fallbackUnit?: string | null;
}): ScopeEvaluationPoint[] {
  const data = input.data ?? {};
  const source = recordedResultSource(input.results);
  const sets = reportedResultSets(input.method);
  const tableKeys = [
    ...new Set(
      sets.flatMap((set) =>
        set.tableKey !== null && set.outputs.expanded_uncertainty
          ? [set.tableKey]
          : [],
      ),
    ),
  ];

  const points: ScopeEvaluationPoint[] = [];
  for (const tableKey of tableKeys) {
    const order = ["after", null, "before"] as const;
    const declaresU = (set: ReportedResultSet) =>
      set.tableKey === tableKey &&
      set.outputs.expanded_uncertainty !== undefined;
    const chosen =
      preferredResultSet(
        sets,
        order,
        (set) =>
          declaresU(set) &&
          set.outputs.expanded_uncertainty !== undefined &&
          reportedValues(set.outputs.expanded_uncertainty, source).some(
            (value) => value !== null,
          ),
      ) ?? preferredResultSet(sets, order, declaresU);
    if (!chosen) continue;
    points.push(
      ...extractPointsForTable({
        tableKey,
        chosen,
        source,
        data,
        dataFields: input.dataFields,
        fallbackUnit: input.fallbackUnit ?? null,
      }),
    );
  }
  return points;
}

function decimalAt(values: ReadonlyArray<string | null>, index: number) {
  const value = values[index];
  if (value === undefined || value === null) return null;
  const exact =
    toExactDecimal(value) ?? toExactDecimal(parseNumericValue(value));
  return exact === null ? null : canonicalDecimalText(exact);
}

function extractPointsForTable(params: {
  tableKey: string;
  chosen: ReportedResultSet;
  source: ReportedResultSource;
  data: Record<string, unknown>;
  dataFields: readonly ScopeDataFieldLike[];
  fallbackUnit: string | null;
}): ScopeEvaluationPoint[] {
  const { tableKey, chosen, source, data, dataFields } = params;
  const uncertainty = chosen.outputs.expanded_uncertainty;
  if (!uncertainty) return [];

  const dataField = dataFields.find((field) => field.key === tableKey);
  const rowsRaw = data[tableKey];
  const rows = Array.isArray(rowsRaw) ? rowsRaw : [];

  const pointColumnKey = pointColumnKeyOf(dataField);
  if (!pointColumnKey) return [];

  const columns = dataField?.columns ?? [];
  const pointColumn = columns.find((column) => column.key === pointColumnKey);
  const declaredPointUnit =
    pointColumn?.unit ??
    dataField?.weighingRangeResolver?.pointUnit ??
    params.fallbackUnit ??
    null;
  const pointUnit = storedUnitFor(declaredPointUnit, params.fallbackUnit);
  if (!pointUnit) return [];

  const uncertaintyUnit =
    storedUnitFor(uncertainty.unit ?? declaredPointUnit, params.fallbackUnit) ??
    pointUnit;

  const uValues = reportedValues(uncertainty, source);
  const factor = chosen.outputs.coverage_factor;
  const kValues = factor ? reportedValues(factor, source) : [];

  const points: ScopeEvaluationPoint[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (typeof row !== "object" || row === null) continue;
    const record: Record<string, unknown> = { ...row };
    const written = record[pointColumnKey];
    const exact =
      toExactDecimal(written) ?? toExactDecimal(parseNumericValue(written));
    if (exact === null) continue;
    points.push({
      value: canonicalDecimalText(exact),
      unit: pointUnit,
      expandedUncertainty: decimalAt(uValues, i),
      uncertaintyUnit,
      coverageFactor: decimalAt(kValues, i),
      tableKey,
      rowIndex: i,
    });
  }

  return points;
}
