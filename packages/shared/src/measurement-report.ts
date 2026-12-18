import {
  formatNominalPoint,
  readReportValue,
  type ReportGrid,
} from "./decimal/report";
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
  "conformity_margin",
  "conformity_verdict",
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
      set.ambiguous.push(`${existing.key} + ${output.key}`);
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
      ? [{ key: entry.key, result: entry.result }]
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

function textOf(value: unknown): string | null {
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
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

export type PointColumnFieldLike = {
  pointColumn?: string | null;
  columns?: ReadonlyArray<{
    key: string;
    quantityKind?: string | null;
    unit?: string | null;
  }> | null;
  weighingRangeResolver?: { pointColumn?: string | null } | null;
};

export function pointColumnKeyOf(
  field: PointColumnFieldLike | null | undefined,
): string | null {
  if (!field) return null;
  const columns = field.columns ?? [];
  const declared = [
    field.pointColumn ?? null,
    field.weighingRangeResolver?.pointColumn ?? null,
  ].find(
    (key) => key !== null && columns.some((column) => column.key === key),
  );
  if (declared) return declared;
  return (
    columns.find((column) => column.quantityKind === "reference")?.key ?? null
  );
}

export type PointLabelOptions = {
  grid?: ReportGrid | null;
  fallbackResolution?: unknown;
  unitText?: (unit: string | null) => string | null;
};

function ownValue(row: object, key: string): unknown {
  return Object.getOwnPropertyDescriptor(row, key)?.value;
}

export function reportedPointLabel(
  field: PointColumnFieldLike | null | undefined,
  row: unknown,
  options: PointLabelOptions = {},
): string | null {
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
  const formatted = formatNominalPoint(ownValue(row, column.key), {
    resolution,
    grid: options.grid ?? null,
  });
  if (formatted === null) return null;
  const ownUnit = column.unit ?? null;
  const unit = options.unitText ? options.unitText(ownUnit) : ownUnit;
  return unit ? `${formatted} ${unit}` : formatted;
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
