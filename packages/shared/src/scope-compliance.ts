import { uiText, uiTextOptions } from "./ui-text.js";
import {
  pointColumnKeyOf,
  preferredResultSet,
  recordedResultSource,
  recordedRowProbability,
  reportedResultSets,
  reportedValues,
  type ReportedMethodLike,
  type ReportedResultSet,
  type ReportedResultSource,
} from "./measurement-report";
import { isLabDayWithinBounds } from "./accreditation";
import {
  conversionRational,
  parseNumericValue,
  type ConversionMode,
} from "./units/convert";
import {
  canonicalUnitFor,
  unitKind,
  type QuantityKind,
} from "./units/registry";
import {
  addRationals,
  approximateCoveragePercent,
  canonicalDecimalText,
  decimalOfRational,
  ENGINE_WORKING_PRECISION,
  multiplyRationals,
  rationalOfDecimal,
  reportGrid,
  toExactDecimal,
  type ExactDecimal,
  type ExactRational,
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
  coverageProbability: string | null;
  tableKey?: string | null;
  rowIndex?: number | null;
};

export type ScopeComplianceStatus =
  | "PASS"
  | "OUT_OF_SCOPE"
  | "U_BELOW_CMC"
  | "PARTIALLY_EVALUATED"
  | "NOT_EVALUATED"
  | "NO_SCOPE_LINES"
  | "METHOD_NOT_VALIDATED";

export type ScopeNotEvaluatedReason =
  | "no_uncertainty"
  | "incompatible_unit"
  | "coverage_probability";

export type ScopeComplianceFinding = {
  kind: "out_of_scope" | "u_below_cmc" | "not_evaluated";
  reason?: ScopeNotEvaluatedReason | null;
  pointValue: number;
  pointUnit: string;
  reportedU: string | null;
  cmcValue: string | null;
  cmcUnit: string | null;
  coveragePercent?: string | null;
  scopeLineId: number | null;
  message: string;
  tableKey?: string | null;
  rowIndex?: number | null;
};

export const CMC_COVERAGE_PERCENT = "95";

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

function compareRationals(left: ExactRational, right: ExactRational): number {
  const difference =
    left.numerator * right.denominator - right.numerator * left.denominator;
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

function rationalOf(
  value: DecimalLike | null | undefined,
): ExactRational | null {
  const exact = toExactDecimal(value);
  return exact === null ? null : rationalOfDecimal(exact);
}

function converted(
  value: ExactRational,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): ExactRational | null {
  return conversionRational(value, fromUnit, toUnit, mode);
}

function absoluteRational(value: ExactRational): ExactRational {
  return value.numerator < 0n
    ? { numerator: -value.numerator, denominator: value.denominator }
    : value;
}

function cmcAtPoint(
  line: AccreditedScopeLineLike,
  valueInRangeUnit: ExactRational,
): ExactRational | null {
  const a = rationalOf(line.cmcA);
  if (a === null) return null;
  if (line.cmcType !== "linear") return a;
  const b = rationalOf(line.cmcB ?? 0);
  if (b === null) return null;
  return addRationals(
    a,
    multiplyRationals(b, absoluteRational(valueInRangeUnit)),
  );
}

function withinRange(
  value: ExactRational,
  min: ExactRational,
  max: ExactRational,
): boolean {
  return compareRationals(value, min) >= 0 && compareRationals(value, max) <= 0;
}

function decimalText(value: ExactRational): string {
  return canonicalDecimalText(
    decimalOfRational(value, ENGINE_WORKING_PRECISION),
  );
}

function statedUncertainty(value: DecimalLike): ExactDecimal | null {
  const grid = reportGrid(value);
  return grid === null ? null : grid.uncertainty;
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
    const pointValue = rationalOf(point.value);
    const pointNumber = Number(point.value);
    const unevaluated = (
      reason: ScopeNotEvaluatedReason,
      message: string,
      extra: Partial<ScopeComplianceFinding> = {},
    ): ScopeComplianceFinding => ({
      kind: "not_evaluated",
      reason,
      pointValue: pointNumber,
      pointUnit: point.unit,
      reportedU: null,
      cmcValue: null,
      cmcUnit: null,
      scopeLineId: null,
      message,
      ...extra,
      ...pointLocation(point),
    });

    const matching = activeLines.flatMap((line) => {
      if (pointKind === null || line.quantityKind !== pointKind) return [];
      if (pointValue === null) return [];
      const valueInRangeUnit = converted(
        pointValue,
        point.unit,
        line.rangeUnit,
        "absolute",
      );
      const min = rationalOf(line.rangeMin);
      const max = rationalOf(line.rangeMax);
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

    const stated =
      point.expandedUncertainty === null
        ? null
        : statedUncertainty(point.expandedUncertainty);
    if (stated === null) {
      findings.push(
        unevaluated(
          "no_uncertainty",
          `Ponto ${point.value} ${point.unit} sem incerteza expandida reportada (sem incerteza): não pôde ser comparado ao escopo. Verifique manualmente.`,
        ),
      );
      continue;
    }

    const percent = approximateCoveragePercent(point.coverageProbability);
    if (percent !== CMC_COVERAGE_PERCENT) {
      findings.push(
        unevaluated(
          "coverage_probability",
          `Ponto ${point.value} ${point.unit}: a incerteza declarada corresponde a aproximadamente ${percent ?? "?"} %, e a CMC a aproximadamente ${CMC_COVERAGE_PERCENT} %; as duas não são comparáveis sem outra avaliação. Verifique manualmente.`,
          { coveragePercent: percent },
        ),
      );
      continue;
    }

    const statedU = rationalOfDecimal(stated);
    let lowest: {
      line: AccreditedScopeLineLike;
      cmc: ExactRational;
      reportedU: ExactRational;
    } | null = null;
    let passed = false;

    for (const { line, valueInRangeUnit } of matching) {
      const cmc = cmcAtPoint(line, valueInRangeUnit);
      const reportedU = converted(
        statedU,
        point.uncertaintyUnit,
        line.cmcUnit,
        "delta",
      );
      if (reportedU === null || cmc === null) continue;
      if (lowest === null || compareRationals(cmc, lowest.cmc) < 0) {
        lowest = { line, cmc, reportedU };
      }
      if (compareRationals(reportedU, cmc) >= 0) {
        passed = true;
        if (line.id != null) matchedScopeLineIds.add(line.id);
        break;
      }
    }

    if (lowest === null) {
      findings.push(
        unevaluated(
          "incompatible_unit",
          `Ponto ${point.value} ${point.unit} não pôde ser comparado ao escopo (incerteza em unidade incompatível com a CMC da linha). Verifique manualmente.`,
        ),
      );
      continue;
    }

    pointsEvaluated += 1;
    if (!passed) {
      const reportedU = decimalText(lowest.reportedU);
      const cmcValue = decimalText(lowest.cmc);
      findings.push({
        kind: "u_below_cmc",
        pointValue: pointNumber,
        pointUnit: point.unit,
        reportedU,
        cmcValue,
        cmcUnit: lowest.line.cmcUnit,
        scopeLineId: lowest.line.id ?? null,
        message: `Incerteza declarada (${reportedU} ${lowest.line.cmcUnit}) menor que a CMC acreditada (${cmcValue} ${lowest.line.cmcUnit}) no ponto ${point.value} ${point.unit}: fora do escopo da acreditação.`,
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
  pointColumn?: string | null;
  columns?:
    | readonly {
        key: string;
        unit?: string | null;
        type?: string;
        quantityKind?: string | null;
      }[]
    | null;
  weighingRangeResolver?: {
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
        results: input.results,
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
  results: Record<string, unknown> | null | undefined;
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
      coverageProbability: recordedRowProbability(
        params.results,
        uncertainty,
        i,
      ),
      tableKey,
      rowIndex: i,
    });
  }

  return points;
}
