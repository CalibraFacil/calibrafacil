import type { MethodDiagnosticCode } from "./diagnostic-codes";
import type {
  MethodDraft,
  MethodInput,
  PlanReference,
  PlanScope,
  PlanSeries,
} from "./types";

export type TableStatistic = "mean" | "sample_stddev" | "count" | "min" | "max";

export type NameKind =
  | { kind: "scalarInput" }
  | { kind: "columnBinding"; table: string; column: string }
  | {
      kind: "statistic";
      table: string;
      column: string;
      statistic: TableStatistic;
    }
  | { kind: "observations" }
  | { kind: "nonNumeric" }
  | { kind: "unboundColumn"; table: string; column: string }
  | { kind: "scalarFormula" }
  | { kind: "rowFormula"; table: string }
  | { kind: "scalarModel" }
  | { kind: "rowModel"; table: string };

export type MethodNamespace = {
  readonly names: ReadonlyMap<string, NameKind>;
  readonly numericColumns: ReadonlyMap<string, ReadonlySet<string>>;
  readonly inputs: ReadonlyMap<string, MethodInput>;
};

export type OwnerKind = "formula" | "criterion" | "modelField";

export type ResolutionProblem = {
  readonly code: MethodDiagnosticCode;
  readonly message: string;
};

export type DirectResolution =
  | { readonly ok: true; readonly reference: PlanReference }
  | { readonly ok: false; readonly problem: ResolutionProblem };

export type ItemResolution =
  | { readonly ok: true; readonly reference: PlanReference }
  | { readonly ok: true; readonly series: PlanSeries }
  | { readonly ok: false; readonly problem: ResolutionProblem };

function isTableStatistic(value: unknown): value is TableStatistic {
  return (
    value === "mean" ||
    value === "sample_stddev" ||
    value === "count" ||
    value === "min" ||
    value === "max"
  );
}

function bindingKind(input: MethodInput): NameKind | undefined {
  if (input.kind !== "scalar") return undefined;
  const metadata = input.metadata;
  if (metadata?.source !== "variable_binding") return undefined;
  const table = metadata.fieldKey;
  const column = metadata.columnKey;
  if (
    metadata.bindingSource === "table_column" &&
    typeof table === "string" &&
    typeof column === "string"
  ) {
    return { kind: "columnBinding", table, column };
  }
  if (
    metadata.bindingSource === "table_statistic" &&
    typeof table === "string" &&
    typeof column === "string" &&
    isTableStatistic(metadata.statistic)
  ) {
    return {
      kind: "statistic",
      table,
      column,
      statistic: metadata.statistic,
    };
  }
  return undefined;
}

export function buildMethodNamespace(draft: MethodDraft): MethodNamespace {
  const names = new Map<string, NameKind>();
  const numericColumns = new Map<string, Set<string>>();
  const inputs = new Map<string, MethodInput>();
  for (const input of draft.inputs) {
    if (input.kind !== "table") continue;
    numericColumns.set(
      input.key,
      new Set(
        input.columns
          .filter((column) => column.type === "number")
          .map((column) => column.key),
      ),
    );
  }
  for (const input of draft.inputs) {
    inputs.set(input.key, input);
    if (input.kind === "table") {
      names.set(input.key, { kind: "nonNumeric" });
      continue;
    }
    if (input.kind === "scalar") {
      const binding = bindingKind(input);
      names.set(
        input.key,
        binding !== undefined &&
          (binding.kind === "columnBinding" || binding.kind === "statistic") &&
          numericColumns.get(binding.table)?.has(binding.column) !== true
          ? {
              kind: "unboundColumn",
              table: binding.table,
              column: binding.column,
            }
          : (binding ?? { kind: "scalarInput" }),
      );
      continue;
    }
    names.set(
      input.key,
      input.kind === "repeated_observation"
        ? { kind: "observations" }
        : { kind: "nonNumeric" },
    );
  }
  for (const formula of draft.formulas) {
    names.set(
      formula.key,
      formula.scope?.kind === "table_row"
        ? { kind: "rowFormula", table: formula.scope.tableKey }
        : { kind: "scalarFormula" },
    );
  }
  for (const model of draft.measurementModels) {
    names.set(
      model.key,
      model.scope?.kind === "table_row"
        ? { kind: "rowModel", table: model.scope.tableKey }
        : { kind: "scalarModel" },
    );
  }
  return { names, numericColumns, inputs };
}

function ownerLabel(owner: OwnerKind): string {
  if (owner === "formula") return "Formula";
  if (owner === "criterion") return "Acceptance criterion";
  return "Measurement model field";
}

function unknownCode(owner: OwnerKind): MethodDiagnosticCode {
  if (owner === "formula") return "UNKNOWN_FORMULA_VARIABLE";
  if (owner === "criterion") return "UNKNOWN_ACCEPTANCE_CRITERION_VARIABLE";
  return "UNKNOWN_MEASUREMENT_MODEL_VARIABLE";
}

function nonNumericCode(owner: OwnerKind): MethodDiagnosticCode {
  return owner === "criterion"
    ? "NON_NUMERIC_ACCEPTANCE_CRITERION_VARIABLE"
    : "NON_NUMERIC_FORMULA_VARIABLE";
}

function rowColumn(
  namespace: MethodNamespace,
  scope: PlanScope,
  name: string,
): boolean {
  return (
    scope.kind === "row" &&
    namespace.numericColumns.get(scope.table)?.has(name) === true
  );
}

export function isSeriesName(
  namespace: MethodNamespace,
  name: string,
  owner: OwnerKind,
): boolean {
  const kind = namespace.names.get(name)?.kind;
  return (
    kind === "observations" ||
    kind === "columnBinding" ||
    kind === "rowFormula" ||
    (owner === "criterion" && kind === "rowModel")
  );
}

export function resolveDirect(
  namespace: MethodNamespace,
  name: string,
  scope: PlanScope,
  owner: OwnerKind,
  ownerKey: string,
): DirectResolution {
  const subject = `${ownerLabel(owner)} ${ownerKey}`;
  const kind = namespace.names.get(name);
  if (kind !== undefined && rowColumn(namespace, scope, name)) {
    return {
      ok: false,
      problem: {
        code: "ROW_FORMULA_VARIABLE_COLLISION",
        message: `${subject} references ${name}, which is both a row column and a method key; use distinct keys`,
      },
    };
  }
  if (kind === undefined) {
    if (scope.kind === "row" && rowColumn(namespace, scope, name)) {
      return {
        ok: true,
        reference: { kind: "cell", table: scope.table, column: name },
      };
    }
    return {
      ok: false,
      problem: {
        code: unknownCode(owner),
        message: `${subject} references unknown variable ${name}`,
      },
    };
  }
  switch (kind.kind) {
    case "scalarInput":
      return { ok: true, reference: { kind: "value", name } };
    case "statistic":
      return {
        ok: true,
        reference:
          kind.statistic === "count"
            ? { kind: "count", table: kind.table, column: kind.column }
            : { kind: "step", name },
      };
    case "scalarFormula":
      return { ok: true, reference: { kind: "step", name } };
    case "scalarModel":
      return owner === "criterion"
        ? { ok: true, reference: { kind: "model", name } }
        : {
            ok: false,
            problem: {
              code: unknownCode(owner),
              message: `${subject} references measurement model ${name}, which only acceptance criteria may use`,
            },
          };
    case "columnBinding":
      if (scope.kind === "row" && scope.table === kind.table) {
        return {
          ok: true,
          reference: { kind: "cell", table: kind.table, column: kind.column },
        };
      }
      return {
        ok: false,
        problem:
          scope.kind === "row"
            ? {
                code: "ROW_FORMULA_CROSS_TABLE_BINDING",
                message: `${subject} cannot reference table-column binding ${name} from table ${kind.table}`,
              }
            : {
                code: "TABLE_COLUMN_BINDING_REQUIRES_AGGREGATE",
                message: `${subject} references table-column binding ${name} directly; use an aggregate such as mean(${name}) or std(${name})`,
              },
      };
    case "rowFormula":
      if (scope.kind === "row" && scope.table === kind.table) {
        return {
          ok: true,
          reference: { kind: "rowStep", table: kind.table, name },
        };
      }
      return {
        ok: false,
        problem:
          scope.kind === "row"
            ? {
                code: "ROW_FORMULA_CROSS_TABLE_DEPENDENCY",
                message: `${subject} cannot reference row formula ${name} from table ${kind.table}`,
              }
            : {
                code: "ROW_FORMULA_OUTPUT_REQUIRES_AGGREGATE",
                message: `${subject} references row formula output ${name} directly; use an aggregate such as mean(${name}), min(${name}), or max(${name})`,
              },
      };
    case "rowModel":
      return {
        ok: false,
        problem:
          owner === "criterion"
            ? {
                code: "ROW_MEASUREMENT_MODEL_OUTPUT_REQUIRES_AGGREGATE",
                message: `${subject} references row measurement model output ${name} directly; use an aggregate such as mean(${name}), min(${name}), or max(${name})`,
              }
            : {
                code: unknownCode(owner),
                message: `${subject} references measurement model ${name}, which only acceptance criteria may use`,
              },
      };
    case "unboundColumn":
      return {
        ok: false,
        problem: {
          code: "VARIABLE_BINDING_TABLE_UNKNOWN",
          message: `${subject} references ${name}, bound to column ${kind.column} of table ${kind.table}, which the method has no numeric column for`,
        },
      };
    case "observations":
    case "nonNumeric":
      return {
        ok: false,
        problem: {
          code: nonNumericCode(owner),
          message:
            kind.kind === "observations"
              ? `${subject} references repeated observations ${name} directly; use an aggregate such as mean(${name})`
              : `${subject} references non-numeric input ${name}`,
        },
      };
  }
}

export function resolveAggregateItem(
  namespace: MethodNamespace,
  name: string,
  scope: PlanScope,
  owner: OwnerKind,
  ownerKey: string,
  wholeOperand: boolean,
): ItemResolution {
  const kind = namespace.names.get(name);
  switch (kind?.kind) {
    case "observations":
      return { ok: true, series: { kind: "observations", input: name } };
    case "columnBinding":
      if (wholeOperand || scope.kind !== "row" || scope.table !== kind.table) {
        return {
          ok: true,
          series: { kind: "column", table: kind.table, column: kind.column },
        };
      }
      break;
    case "rowFormula":
      if (wholeOperand || scope.kind !== "row" || scope.table !== kind.table) {
        return {
          ok: true,
          series: { kind: "rowSteps", table: kind.table, name },
        };
      }
      break;
    case "rowModel":
      if (owner === "criterion") {
        return {
          ok: true,
          series: { kind: "rowModels", table: kind.table, name },
        };
      }
      break;
    default:
      break;
  }
  return resolveDirect(namespace, name, scope, owner, ownerKey);
}

export function isRowScopedReference(reference: PlanReference): boolean {
  return reference.kind === "cell" || reference.kind === "rowStep";
}
