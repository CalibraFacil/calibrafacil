import { uiText, uiTextOptions } from "./ui-text.js";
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

export type ScopeEvaluationPoint = {
  value: number;
  unit: string;
  expandedUncertainty: number | null;
  uncertaintyUnit: string;
  coverageFactor?: number | null;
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

function convertedNumber(
  value: number,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): number | null {
  const converted = convertDecimal(value, fromUnit, toUnit, mode);
  return converted === null ? null : Number(converted);
}

function cmcAtPoint(
  line: AccreditedScopeLineLike,
  valueInRangeUnit: number,
): number {
  if (line.cmcType === "linear") {
    return line.cmcA + (line.cmcB ?? 0) * Math.abs(valueInRangeUnit);
  }
  return line.cmcA;
}

const REL_EPSILON = 1e-9;

function withinRange(value: number, min: number, max: number): boolean {
  const span = Math.max(Math.abs(min), Math.abs(max), 1);
  const eps = span * REL_EPSILON;
  return value >= min - eps && value <= max + eps;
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

    const matching = activeLines.flatMap((line) => {
      if (pointKind === null || line.quantityKind !== pointKind) return [];
      const valueInRangeUnit = convertedNumber(
        point.value,
        point.unit,
        line.rangeUnit,
        "absolute",
      );
      if (valueInRangeUnit == null) return [];
      if (!withinRange(valueInRangeUnit, line.rangeMin, line.rangeMax)) {
        return [];
      }
      return [{ line, valueInRangeUnit }];
    });

    if (matching.length === 0) {
      findings.push({
        kind: "out_of_scope",
        pointValue: point.value,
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

    if (point.expandedUncertainty === null) {
      findings.push({
        kind: "not_evaluated",
        pointValue: point.value,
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
    const reportedExpandedUncertainty = point.expandedUncertainty;

    let best: {
      line: AccreditedScopeLineLike;
      cmc: number;
      reportedU: number;
    } | null = null;
    let passed = false;

    for (const { line, valueInRangeUnit } of matching) {
      const lineK =
        line.coverageFactor != null &&
        Number.isFinite(line.coverageFactor) &&
        line.coverageFactor > 0
          ? line.coverageFactor
          : 2;
      const cmc = (cmcAtPoint(line, valueInRangeUnit) / lineK) * 2;
      const uInCmcUnit = convertedNumber(
        reportedExpandedUncertainty,
        point.uncertaintyUnit,
        line.cmcUnit,
        "delta",
      );
      if (uInCmcUnit == null) continue;

      const k = point.coverageFactor ?? 2;
      const uAtK2 =
        Number.isFinite(k) && k > 0 ? (uInCmcUnit / k) * 2 : uInCmcUnit;
      const reportedU = roundToSignificantDigits(uAtK2, 2);

      if (best === null || cmc < best.cmc) {
        best = { line, cmc, reportedU };
      }
      if (reportedU >= cmc - Math.abs(cmc) * REL_EPSILON) {
        passed = true;
        if (line.id != null) matchedScopeLineIds.add(line.id);
        break;
      }
    }

    if (best === null) {
      findings.push({
        kind: "not_evaluated",
        pointValue: point.value,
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
      findings.push({
        kind: "u_below_cmc",
        pointValue: point.value,
        pointUnit: point.unit,
        reportedU: best.reportedU,
        cmcValue: best.cmc,
        cmcUnit: best.line.cmcUnit,
        scopeLineId: best.line.id ?? null,
        message: `Incerteza reportada (${best.reportedU} ${best.line.cmcUnit}, k=2) menor que a CMC acreditada (${best.cmc} ${best.line.cmcUnit}) no ponto ${point.value} ${point.unit}: fora do escopo da acreditação.`,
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

export type ScopeFormulaLike = {
  outputKey: string;
  unit?: string | null;
  scope?: { kind?: string; tableKey?: string } | null;
  reporting?: { role?: string | null; group?: string | null } | null;
};

export type ScopeDataFieldLike = {
  key: string;
  type?: string;
  unit?: string | null;
  columns?:
    | readonly { key: string; unit?: string | null; type?: string }[]
    | null;
  weighingRangeResolver?: {
    pointColumn?: string | null;
    pointUnit?: string | null;
  } | null;
};

function numericValues(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => numericValues(item));
  }
  const parsed = parseNumericValue(value);
  return parsed === null ? [] : [parsed];
}

function numericSeries(value: unknown): (number | null)[] {
  if (!Array.isArray(value)) {
    const single = parseNumericValue(value);
    return single === null ? [] : [single];
  }
  return value.map((item) => {
    if (Array.isArray(item)) {
      const flat = numericValues(item);
      return flat.length === 1 ? (flat[0] ?? null) : null;
    }
    return parseNumericValue(item);
  });
}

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

const PREFERRED_POINT_COLUMNS = [
  "valor_padrao",
  "carga_nominal",
  "valor_nominal",
  "ponto_calibracao",
  "ponto",
];

function tableKeyOf(formula: ScopeFormulaLike): string | null {
  const scope = formula.scope;
  if (scope && scope.kind === "table_row" && scope.tableKey) {
    return scope.tableKey;
  }
  return null;
}

function isReportedExpandedUncertainty(formula: ScopeFormulaLike): boolean {
  const reporting = formula.reporting;
  if (reporting?.role === "expanded_uncertainty") {
    return reporting.group == null || reporting.group === "calibration_result";
  }
  return false;
}

function suffixRank(outputKey: string): number {
  if (outputKey.endsWith("_apos")) return 0;
  if (outputKey.endsWith("_antes")) return 1;
  return 2;
}

export function extractScopeEvaluationPoints(input: {
  data: Record<string, unknown> | null | undefined;
  results: Record<string, unknown> | null | undefined;
  formulas: readonly ScopeFormulaLike[];
  dataFields: readonly ScopeDataFieldLike[];
  fallbackUnit?: string | null;
}): ScopeEvaluationPoint[] {
  const results = input.results ?? {};
  const data = input.data ?? {};

  let uFormulas = input.formulas.filter(isReportedExpandedUncertainty);
  if (uFormulas.length === 0) {
    uFormulas = input.formulas.filter((f) =>
      /(^|_)incerteza_expandida(_|$)/.test(f.outputKey),
    );
  }

  const seriesByTable = new Map<
    string,
    { formula: ScopeFormulaLike; values: (number | null)[] }
  >();
  const ranked = uFormulas
    .map((formula) => ({
      formula,
      values: numericSeries(results[formula.outputKey]),
    }))
    .sort(
      (a, b) =>
        suffixRank(a.formula.outputKey) - suffixRank(b.formula.outputKey),
    );
  for (const withValues of [true, false]) {
    for (const entry of ranked) {
      const hasValues = entry.values.some((value) => value !== null);
      if (hasValues !== withValues) continue;
      const tableKey = tableKeyOf(entry.formula);
      if (!tableKey || seriesByTable.has(tableKey)) continue;
      seriesByTable.set(tableKey, entry);
    }
  }

  const points: ScopeEvaluationPoint[] = [];
  for (const [tableKey, chosen] of seriesByTable) {
    points.push(
      ...extractPointsForTable({
        tableKey,
        chosen,
        data,
        results,
        formulas: input.formulas,
        dataFields: input.dataFields,
        fallbackUnit: input.fallbackUnit ?? null,
      }),
    );
  }
  return points;
}

function extractPointsForTable(params: {
  tableKey: string;
  chosen: { formula: ScopeFormulaLike; values: (number | null)[] };
  data: Record<string, unknown>;
  results: Record<string, unknown>;
  formulas: readonly ScopeFormulaLike[];
  dataFields: readonly ScopeDataFieldLike[];
  fallbackUnit: string | null;
}): ScopeEvaluationPoint[] {
  const { tableKey, chosen, data, results, formulas, dataFields } = params;

  const dataField = dataFields.find((field) => field.key === tableKey);
  const rowsRaw = data[tableKey];
  const rows = Array.isArray(rowsRaw) ? rowsRaw : [];

  const columns = dataField?.columns ?? [];
  const resolverColumn = dataField?.weighingRangeResolver?.pointColumn ?? null;
  const pointColumnKey =
    resolverColumn ??
    PREFERRED_POINT_COLUMNS.find((key) =>
      columns.some((column) => column.key === key),
    ) ??
    columns.find((column) => column.type === "number")?.key ??
    null;
  if (!pointColumnKey) return [];

  const pointColumn = columns.find((column) => column.key === pointColumnKey);
  const declaredPointUnit =
    pointColumn?.unit ??
    dataField?.weighingRangeResolver?.pointUnit ??
    params.fallbackUnit ??
    null;
  const pointUnit = storedUnitFor(declaredPointUnit, params.fallbackUnit);
  if (!pointUnit) return [];

  const uncertaintyUnit =
    storedUnitFor(
      chosen.formula.unit ?? declaredPointUnit,
      params.fallbackUnit,
    ) ?? pointUnit;

  const wantedRank = suffixRank(chosen.formula.outputKey);
  let kFormulas = formulas.filter(
    (f) =>
      tableKeyOf(f) === tableKey && f.reporting?.role === "coverage_factor",
  );
  if (kFormulas.length === 0) {
    kFormulas = formulas.filter(
      (f) =>
        tableKeyOf(f) === tableKey && /(^|_)fator_k(_|$)/.test(f.outputKey),
    );
  }
  const kFormula =
    kFormulas.find((f) => suffixRank(f.outputKey) === wantedRank) ??
    kFormulas[0] ??
    null;
  const kValues = kFormula ? numericSeries(results[kFormula.outputKey]) : [];

  const points: ScopeEvaluationPoint[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (typeof row !== "object" || row === null) continue;
    const record: Record<string, unknown> = { ...row };
    const value = parseNumericValue(record[pointColumnKey]);
    if (value == null) continue;
    const expandedUncertainty = chosen.values[i] ?? null;
    points.push({
      value,
      unit: pointUnit,
      expandedUncertainty,
      uncertaintyUnit,
      coverageFactor: kValues[i] ?? null,
      tableKey,
      rowIndex: i,
    });
  }

  return points;
}
