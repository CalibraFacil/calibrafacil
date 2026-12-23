import { compareDecimalText } from "./decimal/exact";
import {
  formatCoverageFactor,
  isProbabilityText,
  localizeDecimalText,
  nominalPointDecimalText,
  readReportValue,
  type ReportGrid,
} from "./decimal/report";
import {
  DOMINANT_CONTRIBUTION_COVERAGES,
  DOMINANT_DISTRIBUTIONS,
  type DominantContributionCoverage,
  type DominantDistribution,
  type MethodTableColumnRole,
  type MethodTableRole,
} from "./method-model";
import { isRecord } from "./record";

export type ReportedPhase = "before" | "after";

type ReportingLike = {
  role?: string | null;
  group?: string | null;
  phase?: string | null;
  includeInCertificate?: boolean | null;
} | null;

type ScopeLike = { kind?: string; tableKey?: string } | null;

export type ReportedFormulaLike = {
  outputKey: string;
  label?: string | null;
  unit?: string | null;
  scope?: ScopeLike;
  reporting?: ReportingLike;
};

export type ReportedModelLike = {
  key: string;
  label?: string | null;
  outputUnit?: string | null;
  scope?: ScopeLike;
  reporting?: ReportingLike;
};

export type ReportedMethodLike = {
  formulas?: ReadonlyArray<ReportedFormulaLike> | null;
  measurementModels?: ReadonlyArray<ReportedModelLike> | null;
};

export const RESULT_VALUE_ROLES = [
  "primary_result",
  "measured_value",
  "mean_indication",
] as const;

export const RESULT_ROW_ROLES = [
  ...RESULT_VALUE_ROLES,
  "reference_value",
  "expanded_uncertainty",
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
  "tolerance_lower_limit",
  "tolerance_upper_limit",
] as const;

export type ResultRowRole = (typeof RESULT_ROW_ROLES)[number];

export const MODEL_SUPPLIED_ROLES = [
  "expanded_uncertainty",
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
] as const satisfies readonly ResultRowRole[];

export type ModelField =
  | "value"
  | "expandedUncertainty"
  | "combinedStandardUncertainty"
  | "coverageFactor"
  | "effectiveDegreesOfFreedom";

export type ReportedOutput = {
  role: ResultRowRole;
  key: string;
  label: string;
  unit: string | null;
  includeInCertificate: boolean;
  source: { kind: "formula" } | { kind: "model"; field: ModelField };
};

export type ReportedResultSet = {
  tableKey: string | null;
  phase: ReportedPhase | null;
  outputs: Partial<Record<ResultRowRole, ReportedOutput>>;
  ambiguous: string[];
};

const MODEL_FIELD_OF_ROLE: Readonly<
  Record<(typeof MODEL_SUPPLIED_ROLES)[number], ModelField>
> = {
  expanded_uncertainty: "expandedUncertainty",
  combined_standard_uncertainty: "combinedStandardUncertainty",
  coverage_factor: "coverageFactor",
  effective_degrees_of_freedom: "effectiveDegreesOfFreedom",
};

function isResultRowRole(value: unknown): value is ResultRowRole {
  return RESULT_ROW_ROLES.some((role) => role === value);
}

function isModelValueRole(
  value: unknown,
): value is "primary_result" | "measured_value" {
  return value === "primary_result" || value === "measured_value";
}

export function reportedPhaseOf(
  reporting: ReportingLike | undefined,
): ReportedPhase | null {
  const phase = reporting?.phase;
  return phase === "before" || phase === "after" ? phase : null;
}

export function reportedTableKeyOf(
  scope: ScopeLike | undefined,
): string | null {
  return scope?.kind === "table_row" && scope.tableKey ? scope.tableKey : null;
}

function setKey(tableKey: string | null, phase: ReportedPhase | null): string {
  return `${tableKey ?? ""}\u0000${phase ?? ""}`;
}

export function reportedResultSets(
  method: ReportedMethodLike,
): ReportedResultSet[] {
  const sets = new Map<string, ReportedResultSet>();
  const setFor = (tableKey: string | null, phase: ReportedPhase | null) => {
    const key = setKey(tableKey, phase);
    const known = sets.get(key);
    if (known) return known;
    const created: ReportedResultSet = {
      tableKey,
      phase,
      outputs: {},
      ambiguous: [],
    };
    sets.set(key, created);
    return created;
  };
  const claim = (set: ReportedResultSet, output: ReportedOutput) => {
    const existing = set.outputs[output.role];
    if (existing) {
      set.ambiguous.push(`${existing.label} + ${output.label}`);
      return;
    }
    set.outputs[output.role] = output;
  };

  for (const model of method.measurementModels ?? []) {
    const role = model.reporting?.role;
    if (!isModelValueRole(role)) continue;
    const set = setFor(
      reportedTableKeyOf(model.scope),
      reportedPhaseOf(model.reporting),
    );
    const base = {
      key: model.key,
      label: model.label || model.key,
      unit: model.outputUnit ?? null,
      includeInCertificate: model.reporting?.includeInCertificate !== false,
    };
    claim(set, { ...base, role, source: { kind: "model", field: "value" } });
    for (const supplied of MODEL_SUPPLIED_ROLES) {
      claim(set, {
        ...base,
        role: supplied,
        unit:
          supplied === "coverage_factor" ||
          supplied === "effective_degrees_of_freedom"
            ? null
            : base.unit,
        source: { kind: "model", field: MODEL_FIELD_OF_ROLE[supplied] },
      });
    }
  }

  for (const formula of method.formulas ?? []) {
    const role = formula.reporting?.role;
    if (!isResultRowRole(role)) continue;
    claim(
      setFor(
        reportedTableKeyOf(formula.scope),
        reportedPhaseOf(formula.reporting),
      ),
      {
        role,
        key: formula.outputKey,
        label: formula.label || formula.outputKey,
        unit: formula.unit ?? null,
        includeInCertificate: formula.reporting?.includeInCertificate !== false,
        source: { kind: "formula" },
      },
    );
  }

  return [...sets.values()];
}

export function resultValueOutput(
  set: ReportedResultSet,
): ReportedOutput | null {
  for (const role of RESULT_VALUE_ROLES) {
    const output = set.outputs[role];
    if (output) return output;
  }
  return null;
}

export function preferredResultSet(
  sets: readonly ReportedResultSet[],
  phases: ReadonlyArray<ReportedPhase | null>,
  predicate: (set: ReportedResultSet) => boolean = () => true,
): ReportedResultSet | null {
  for (const phase of phases) {
    const found = sets.find((set) => set.phase === phase && predicate(set));
    if (found) return found;
  }
  return null;
}

export type ModelResultLike = {
  key: string;
  result: unknown;
  coverageFactorProbability?: unknown;
  degreesOfFreedomRule?: unknown;
  dominantDistribution?: unknown;
};

export type ReportedResultSource = {
  outputs: Readonly<Record<string, unknown>>;
  models: ReadonlyArray<ModelResultLike>;
};

const RECORDED_EXECUTION_KEY = "__compiledExecution";

function modelEntries(value: unknown): ModelResultLike[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) =>
    isRecord(entry) && typeof entry.key === "string"
      ? [
          {
            key: entry.key,
            result: entry.result,
            coverageFactorProbability: entry.coverageFactorProbability,
            degreesOfFreedomRule: entry.degreesOfFreedomRule,
            dominantDistribution: entry.dominantDistribution,
          },
        ]
      : [],
  );
}

export function recordedResultSource(
  results: Readonly<Record<string, unknown>> | null | undefined,
): ReportedResultSource {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  return {
    outputs: results ?? {},
    models: modelEntries(
      isRecord(envelope) ? envelope.measurementModelResults : undefined,
    ),
  };
}

function probabilityTextOf(value: unknown): string | null {
  return isProbabilityText(value) ? value : null;
}

export function recordedRowProbability(
  results: Readonly<Record<string, unknown>> | null | undefined,
  output: ReportedOutput,
  index: number,
): string | null {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  if (output.source.kind === "formula") {
    const coverage = isRecord(envelope) ? envelope.coverage : undefined;
    return isRecord(coverage) ? probabilityTextOf(coverage.probability) : null;
  }
  const model = recordedResultSource(results).models.find(
    (entry) => entry.key === output.key,
  );
  if (!model) return null;
  const rows = Array.isArray(model.result) ? model.result : [model.result];
  const row = rows[index];
  const stated = isRecord(row) ? row.coverageProbability : undefined;
  if (stated !== undefined) return probabilityTextOf(stated);
  const dominant = recordedDominantDistribution(model, index);
  return dominant
    ? dominant.probability
    : probabilityTextOf(model.coverageFactorProbability);
}

function textOf(value: unknown): string | null {
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function acceptanceCriterionKey(index: number): string {
  return `criterion_${index + 1}`;
}

export function recordedCriterionOutcomes(
  results: Readonly<Record<string, unknown>> | null | undefined,
): ReadonlyMap<string, boolean> {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  const entries = isRecord(envelope)
    ? envelope.acceptanceCriteriaResults
    : undefined;
  const outcomes = new Map<string, boolean>();
  if (!Array.isArray(entries)) return outcomes;
  for (const entry of entries) {
    if (
      isRecord(entry) &&
      typeof entry.key === "string" &&
      typeof entry.passed === "boolean"
    ) {
      outcomes.set(entry.key, entry.passed);
    }
  }
  return outcomes;
}

export function reportedValues(
  output: ReportedOutput,
  source: ReportedResultSource,
): Array<string | null> {
  if (output.source.kind === "formula") {
    const value = source.outputs[output.key];
    if (value === undefined || value === null) return [];
    return (Array.isArray(value) ? value : [value]).map(textOf);
  }
  const field = output.source.field;
  const model = source.models.find((entry) => entry.key === output.key);
  if (!model) return [];
  const rows = Array.isArray(model.result) ? model.result : [model.result];
  return rows.map((row) => (isRecord(row) ? textOf(row[field]) : null));
}

export function reportedValueKinds(
  method: ReportedMethodLike,
): ReadonlyMap<string, ResultRowRole> {
  const kinds = new Map<string, ResultRowRole>();
  for (const formula of method.formulas ?? []) {
    const role = formula.reporting?.role;
    if (isResultRowRole(role)) kinds.set(formula.outputKey, role);
  }
  return kinds;
}

export type DeclaredColumnLike = {
  key: string;
  label?: string | null;
  type?: string | null;
  unit?: string | null;
  role?: string | null;
  phase?: string | null;
  quantityKind?: string | null;
};

export type DeclaredTableLike = {
  key: string;
  label?: string | null;
  type?: string | null;
  tableRole?: string | null;
  columns?: ReadonlyArray<DeclaredColumnLike> | null;
};

const TABLE_ROLE_ORDER: readonly MethodTableRole[] = [
  "calibration_points",
  "eccentricity",
  "repeatability",
];

export function tableRoleOf(
  field: DeclaredTableLike | null | undefined,
): MethodTableRole | null {
  const role = field?.tableRole;
  return TABLE_ROLE_ORDER.find((candidate) => candidate === role) ?? null;
}

export function declaredTables<T extends DeclaredTableLike>(
  fields: ReadonlyArray<T> | null | undefined,
): T[] {
  return [...(fields ?? [])]
    .filter((field) => tableRoleOf(field) !== null)
    .sort(
      (left, right) =>
        TABLE_ROLE_ORDER.indexOf(tableRoleOf(left) ?? "calibration_points") -
        TABLE_ROLE_ORDER.indexOf(tableRoleOf(right) ?? "calibration_points"),
    );
}

export function declaredTable<T extends DeclaredTableLike>(
  fields: ReadonlyArray<T> | null | undefined,
  role: MethodTableRole,
): T | null {
  return (fields ?? []).find((field) => tableRoleOf(field) === role) ?? null;
}

type ColumnOf<T extends DeclaredTableLike> = NonNullable<T["columns"]>[number];

export function columnsWithRole<T extends DeclaredTableLike>(
  field: T | null | undefined,
  role: MethodTableColumnRole,
): Array<ColumnOf<T>> {
  return (field?.columns ?? []).filter((column) => column.role === role);
}

export function columnWithRole<T extends DeclaredTableLike>(
  field: T | null | undefined,
  role: MethodTableColumnRole,
): ColumnOf<T> | null {
  return columnsWithRole(field, role)[0] ?? null;
}

function phaseOfColumn(column: DeclaredColumnLike): ReportedPhase | null {
  return column.phase === "before" || column.phase === "after"
    ? column.phase
    : null;
}

export function readingColumns<T extends DeclaredTableLike>(
  field: T | null | undefined,
  phase: ReportedPhase | null,
): Array<ColumnOf<T>> {
  const readings = columnsWithRole(field, "reading");
  if (phase === null) return readings;
  return readings.filter((column) => {
    const own = phaseOfColumn(column);
    return own === null || own === phase;
  });
}

export function readingColumnInPhase<T extends DeclaredTableLike>(
  field: T | null | undefined,
  phase: ReportedPhase,
): ColumnOf<T> | null {
  return (
    columnsWithRole(field, "reading").find(
      (column) => phaseOfColumn(column) === phase,
    ) ?? null
  );
}

export type PointColumnFieldLike = {
  pointColumn?: string | null;
  columns?: ReadonlyArray<{
    key: string;
    quantityKind?: string | null;
    unit?: string | null;
  }> | null;
};

export function pointColumnKeyOf(
  field: PointColumnFieldLike | null | undefined,
): string | null {
  const declared = field?.pointColumn ?? null;
  if (declared === null) return null;
  return (field?.columns ?? []).some((column) => column.key === declared)
    ? declared
    : null;
}

export type PointLabelOptions = {
  grid?: ReportGrid | null;
  fallbackResolution?: unknown;
  unitText?: (unit: string | null) => string | null;
};

function ownValue(row: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(row, key)?.value;
}

export type ReportedPoint = { value: string; unit: string | null };

export function reportedPoint(
  field: PointColumnFieldLike | null | undefined,
  row: unknown,
  options: Omit<PointLabelOptions, "unitText"> = {},
): ReportedPoint | null {
  if (!field || !isRecord(row)) return null;
  const columns = field.columns ?? [];
  const pointKey = pointColumnKeyOf(field);
  const column = columns.find((candidate) => candidate.key === pointKey);
  if (!column) return null;
  const resolutionColumn = columns.find(
    (candidate) => candidate.quantityKind === "resolution",
  );
  const rowResolution = resolutionColumn
    ? ownValue(row, resolutionColumn.key)
    : undefined;
  const resolution =
    readReportValue(rowResolution) !== null
      ? rowResolution
      : options.fallbackResolution;
  const value = nominalPointDecimalText(ownValue(row, column.key), {
    resolution,
    grid: options.grid ?? null,
  });
  return value === null ? null : { value, unit: column.unit ?? null };
}

export function reportedPointText(
  point: ReportedPoint,
  unitText?: (unit: string | null) => string | null,
): string {
  const formatted = localizeDecimalText(point.value);
  const unit = unitText ? unitText(point.unit) : point.unit;
  return unit ? `${formatted} ${unit}` : formatted;
}

export function reportedPointLabel(
  field: PointColumnFieldLike | null | undefined,
  row: unknown,
  options: PointLabelOptions = {},
): string | null {
  const point = reportedPoint(field, row, options);
  return point === null ? null : reportedPointText(point, options.unitText);
}

export function pointColumnUnitOf(
  field: PointColumnFieldLike | null | undefined,
): string | null {
  const pointKey = pointColumnKeyOf(field);
  return (
    field?.columns?.find((column) => column.key === pointKey)?.unit ?? null
  );
}

function textField(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function reportedModelsOf(value: unknown): ReportedModelLike[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.key !== "string") return [];
    const reporting = isRecord(entry.reporting) ? entry.reporting : null;
    const scope = isRecord(entry.scope) ? entry.scope : null;
    return [
      {
        key: entry.key,
        label: textField(entry.label),
        outputUnit: textField(entry.outputUnit),
        scope: scope
          ? {
              ...(typeof scope.kind === "string" ? { kind: scope.kind } : {}),
              ...(typeof scope.tableKey === "string"
                ? { tableKey: scope.tableKey }
                : {}),
            }
          : null,
        reporting: reporting
          ? {
              role: textField(reporting.role),
              phase: textField(reporting.phase),
              includeInCertificate:
                typeof reporting.includeInCertificate === "boolean"
                  ? reporting.includeInCertificate
                  : null,
            }
          : null,
      },
    ];
  });
}

export type RecordedDominantDistribution = {
  taken: DominantContributionCoverage;
  probability: string;
  quantity: string;
  distribution: DominantDistribution;
  share: string;
  ratio: string;
  coverageFactor: string;
  enlargedQuantities: string[];
  studentT: {
    coverageFactor: string;
    coverageDegreesOfFreedom: string;
    expandedUncertainty: string;
  };
};

function dominantDistributionOf(value: unknown): DominantDistribution | null {
  return DOMINANT_DISTRIBUTIONS.find((item) => item === value) ?? null;
}

function readDominantDistribution(
  value: unknown,
): RecordedDominantDistribution | null {
  if (!isRecord(value) || !isRecord(value.studentT)) return null;
  const taken = DOMINANT_CONTRIBUTION_COVERAGES.find(
    (item) => item === value.taken,
  );
  const distribution = dominantDistributionOf(value.distribution);
  const probability = probabilityTextOf(value.probability);
  const quantity = textOf(value.quantity);
  const share = textOf(value.share);
  const ratio = textOf(value.ratio);
  const coveringFactor = textOf(value.coverageFactor);
  const enlarged = Array.isArray(value.enlargedQuantities)
    ? value.enlargedQuantities.filter(
        (item: unknown): item is string => typeof item === "string",
      )
    : null;
  const coverageFactor = textOf(value.studentT.coverageFactor);
  const coverageDegreesOfFreedom = textOf(
    value.studentT.coverageDegreesOfFreedom,
  );
  const expandedUncertainty = textOf(value.studentT.expandedUncertainty);
  if (
    taken === undefined ||
    coveringFactor === null ||
    enlarged === null ||
    distribution === null ||
    probability === null ||
    quantity === null ||
    share === null ||
    ratio === null ||
    coverageFactor === null ||
    coverageDegreesOfFreedom === null ||
    expandedUncertainty === null
  ) {
    return null;
  }
  return {
    taken,
    probability,
    quantity,
    distribution,
    share,
    ratio,
    coverageFactor: coveringFactor,
    enlargedQuantities: enlarged,
    studentT: { coverageFactor, coverageDegreesOfFreedom, expandedUncertainty },
  };
}

export function recordedDominantDistribution(
  model: Pick<ModelResultLike, "result" | "dominantDistribution">,
  index: number,
): RecordedDominantDistribution | null {
  const annotation = model.dominantDistribution;
  if (Array.isArray(model.result)) {
    return Array.isArray(annotation)
      ? readDominantDistribution(annotation[index])
      : null;
  }
  return index === 0 && !Array.isArray(annotation)
    ? readDominantDistribution(annotation)
    : null;
}

export type ModelBudgetLine = {
  symbol: string;
  label: string | null;
  kind: string | null;
  standardUncertainty: string;
  sensitivity: string;
  share: string | null;
};

export function modelBudgetLines(row: unknown): ModelBudgetLine[] {
  if (!isRecord(row) || !Array.isArray(row.budget)) return [];
  return row.budget.flatMap((entry: unknown) => {
    if (!isRecord(entry)) return [];
    const symbol = textOf(entry.symbol);
    const standardUncertainty = textOf(entry.standardUncertainty);
    const sensitivity = textOf(entry.sensitivity);
    if (
      symbol === null ||
      standardUncertainty === null ||
      sensitivity === null
    ) {
      return [];
    }
    const label = isRecord(entry.metadata)
      ? textOf(entry.metadata.label)
      : null;
    return [
      {
        symbol,
        label,
        kind: textOf(entry.kind),
        standardUncertainty,
        sensitivity,
        share: textOf(entry.share),
      },
    ];
  });
}

export type RecordedJointResult = {
  group: string;
  row: number | null;
  models: string[];
  covariance: string[][];
  correlation: (string | null)[][];
};

function textMatrix(value: unknown): (string | null)[][] | null {
  if (!Array.isArray(value)) return null;
  const rows: (string | null)[][] = [];
  for (const row of value) {
    if (!Array.isArray(row)) return null;
    rows.push(
      row.map((cell: unknown) => (typeof cell === "string" ? cell : null)),
    );
  }
  return rows;
}

export function recordedJointResults(
  results: Readonly<Record<string, unknown>> | null | undefined,
): RecordedJointResult[] {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  const entries = isRecord(envelope) ? envelope.jointResults : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.group !== "string") return [];
    const models = Array.isArray(entry.models)
      ? entry.models.filter(
          (model: unknown): model is string => typeof model === "string",
        )
      : [];
    const covariance = textMatrix(entry.covariance);
    const correlation = textMatrix(entry.correlation);
    if (covariance === null || correlation === null) return [];
    return [
      {
        group: entry.group,
        row: typeof entry.row === "number" ? entry.row : null,
        models,
        covariance: covariance.map((row) => row.map((cell) => cell ?? "")),
        correlation,
      },
    ];
  });
}

export type RecordedFitPoint = {
  row: number;
  x: string;
  y: string;
  standardUncertainty: string | null;
  sharedVariance: string | null;
};

export type RecordedFitPrediction = {
  x: string;
  value: string;
  standardUncertainty: string;
  coverageFactor: string | null;
  expandedUncertainty: string | null;
  atPoint: boolean;
};

export type RecordedFitResult = {
  key: string;
  inputFingerprint: string | null;
  resultFingerprint: string | null;
  points: RecordedFitPoint[];
  parameters: { power: number; value: string; standardUncertainty: string }[];
  correlation: (string | null)[][];
  degreesOfFreedom: string | null;
  residualDegreesOfFreedom: string | null;
  residualSumOfSquares: string | null;
  residualStandardDeviation: string | null;
  consistent: boolean | null;
  refit: RecordedFitRefit | null;
  predictions: RecordedFitPrediction[];
  range: { low: string; high: string } | null;
};

export type RecordedFitRefit = {
  standardDeviation: string;
  firstChiSquared: string;
  chiSquared: string;
};

function recordedFitRefit(entry: unknown): RecordedFitRefit | null {
  if (!isRecord(entry)) return null;
  const standardDeviation = textOf(entry.standardDeviation);
  const firstChiSquared = textOf(entry.firstChiSquared);
  const chiSquared = textOf(entry.chiSquared);
  return standardDeviation === null ||
    firstChiSquared === null ||
    chiSquared === null
    ? null
    : { standardDeviation, firstChiSquared, chiSquared };
}

function recordedFitPoint(entry: unknown): RecordedFitPoint[] {
  if (!isRecord(entry) || typeof entry.row !== "number") return [];
  const x = textOf(entry.x);
  const y = textOf(entry.y);
  if (x === null || y === null) return [];
  return [
    {
      row: entry.row,
      x,
      y,
      standardUncertainty: textOf(entry.standardUncertainty),
      sharedVariance: textOf(entry.sharedVariance),
    },
  ];
}

function recordedFitPrediction(entry: unknown): RecordedFitPrediction[] {
  if (!isRecord(entry)) return [];
  const x = textOf(entry.x);
  const value = textOf(entry.value);
  const standardUncertainty = textOf(entry.standardUncertainty);
  if (x === null || value === null || standardUncertainty === null) return [];
  return [
    {
      x,
      value,
      standardUncertainty,
      coverageFactor: textOf(entry.coverageFactor),
      expandedUncertainty: textOf(entry.expandedUncertainty),
      atPoint: entry.atPoint === true,
    },
  ];
}

export function recordedFitResults(
  results: Readonly<Record<string, unknown>> | null | undefined,
): RecordedFitResult[] {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  const entries = isRecord(envelope) ? envelope.fitResults : undefined;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    if (!isRecord(entry) || typeof entry.key !== "string") return [];
    const range = isRecord(entry.range) ? entry.range : null;
    const low = range ? textOf(range.low) : null;
    const high = range ? textOf(range.high) : null;
    return [
      {
        key: entry.key,
        inputFingerprint: textOf(entry.inputFingerprint),
        resultFingerprint: textOf(entry.resultFingerprint),
        points: Array.isArray(entry.points)
          ? entry.points.flatMap(recordedFitPoint)
          : [],
        parameters: Array.isArray(entry.parameters)
          ? entry.parameters.flatMap((parameter: unknown) => {
              if (!isRecord(parameter)) return [];
              const value = textOf(parameter.value);
              const standardUncertainty = textOf(parameter.standardUncertainty);
              return typeof parameter.power === "number" &&
                value !== null &&
                standardUncertainty !== null
                ? [{ power: parameter.power, value, standardUncertainty }]
                : [];
            })
          : [],
        correlation: textMatrix(entry.correlation) ?? [],
        degreesOfFreedom: textOf(entry.degreesOfFreedom),
        residualDegreesOfFreedom: textOf(entry.residualDegreesOfFreedom),
        residualSumOfSquares: textOf(entry.residualSumOfSquares),
        residualStandardDeviation: textOf(entry.residualStandardDeviation),
        consistent:
          typeof entry.consistent === "boolean" ? entry.consistent : null,
        refit: recordedFitRefit(entry.refit),
        predictions: Array.isArray(entry.predictions)
          ? entry.predictions.flatMap(recordedFitPrediction)
          : [],
        range: low !== null && high !== null ? { low, high } : null,
      },
    ];
  });
}

export function coverageFactorRange(
  predictions: readonly Pick<RecordedFitPrediction, "coverageFactor">[],
): string | null {
  const factors = predictions.flatMap((prediction) =>
    prediction.coverageFactor === null ? [] : [prediction.coverageFactor],
  );
  const [first, ...others] = factors;
  if (first === undefined) return null;
  const pick = (sign: 1 | -1) =>
    others.reduce(
      (best, factor) =>
        compareDecimalText(factor, best) * sign > 0 ? factor : best,
      first,
    );
  const low = formatCoverageFactor(pick(-1));
  const high = formatCoverageFactor(pick(1));
  if (low === null || high === null) return null;
  return low === high ? low : `${low}–${high}`;
}

const SUBSCRIPTS = ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉"];
const SUPERSCRIPTS = ["⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹"];

function digits(value: number, glyphs: readonly string[]): string {
  return [...String(value)]
    .map((digit) => glyphs[Number(digit)] ?? digit)
    .join("");
}

export function curveFitParameterSymbol(power: number): string {
  return `a${digits(power, SUBSCRIPTS)}`;
}

export function curveFitEquation(
  powers: readonly number[],
  center: string | null,
): string {
  const variable = center === null ? "x" : `(x − ${center})`;
  const terms = powers.map((power) => {
    const symbol = curveFitParameterSymbol(power);
    if (power === 0) return symbol;
    if (power === 1) return `${symbol}·${variable}`;
    return `${symbol}·${variable}${digits(power, SUPERSCRIPTS)}`;
  });
  return `f(x) = ${terms.join(" + ")}`;
}
