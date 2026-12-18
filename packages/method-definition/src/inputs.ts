import type { MethodDiagnosticCode } from "./diagnostic-codes";
import type { DecimalText } from "@calibra-facil/math-engine/client";
import { isRecord, toRecord } from "@calibra-facil/shared/record";
import {
  compareDecimalText,
  isIntegerDecimalText,
} from "@calibra-facil/shared/decimal";
import { readDecimal, type DecimalRefusalReason } from "./decimal";
import { errorDiagnostic } from "./diagnostics";
import { activationOf, isActive, isColumnActive } from "./plan";
import type {
  CalibrationPhaseSnapshot,
  MethodDiagnostic,
  MethodInput,
  SafeMetadata,
  TableInput,
} from "./types";

export type TableValues = {
  readonly rows: readonly ReadonlyMap<string, DecimalText>[];
};

export type EvaluationValues = {
  readonly scalars: ReadonlyMap<string, DecimalText>;
  readonly observations: ReadonlyMap<string, readonly DecimalText[]>;
  readonly tables: ReadonlyMap<string, TableValues>;
};

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === "";
}

function refusalDetails(
  reason: DecimalRefusalReason,
): MethodDiagnostic["details"] {
  return { reason };
}

function decimalDiagnostic(
  code: MethodDiagnosticCode,
  subject: string,
  path: string,
  reason: DecimalRefusalReason,
): MethodDiagnostic {
  return errorDiagnostic(
    code,
    `${subject} must be a decimal number written as digits, an optional fraction after a point and an optional exponent (${reason})`,
    path,
    refusalDetails(reason),
  );
}

function readScalar(
  input: Extract<MethodInput, { kind: "scalar" }>,
  value: unknown,
  diagnostics: MethodDiagnostic[],
): DecimalText | undefined {
  const path = `inputs.${input.key}`;
  const reading = readDecimal(value);
  if (!reading.ok) {
    diagnostics.push(
      decimalDiagnostic(
        "PREVIEW_INPUT_NOT_DECIMAL",
        `Preview input ${input.key}`,
        path,
        reading.reason,
      ),
    );
    return undefined;
  }
  const constraints = input.constraints;
  if (
    constraints?.min !== undefined &&
    compareDecimalText(reading.text, String(constraints.min)) < 0
  ) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_INPUT_BELOW_MIN",
        `Preview input ${input.key} is below minimum ${constraints.min}`,
        path,
      ),
    );
    return undefined;
  }
  if (
    constraints?.max !== undefined &&
    compareDecimalText(reading.text, String(constraints.max)) > 0
  ) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_INPUT_ABOVE_MAX",
        `Preview input ${input.key} is above maximum ${constraints.max}`,
        path,
      ),
    );
    return undefined;
  }
  if (constraints?.integer && !isIntegerDecimalText(reading.text)) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_INPUT_NOT_INTEGER",
        `Preview input ${input.key} must be an integer`,
        path,
      ),
    );
    return undefined;
  }
  return reading.text;
}

function bindingValue(
  metadata: SafeMetadata,
  raw: Record<string, unknown>,
): { value: unknown; path: string } | undefined {
  switch (metadata.bindingSource) {
    case "data_field": {
      const fieldKey = String(metadata.fieldKey);
      return { value: raw[fieldKey], path: `inputs.${fieldKey}` };
    }
    case "environment": {
      const field = String(metadata.field);
      const environment = raw.environment;
      return {
        value: isRecord(environment) ? environment[field] : undefined,
        path: `inputs.environment.${field}`,
      };
    }
    case "standard":
      return standardValue(metadata, raw);
    default:
      return undefined;
  }
}

function nominalKey(value: unknown): string {
  return typeof value === "string" || typeof value === "number"
    ? String(value).replace(/\s+/g, "")
    : "";
}

function standardValue(
  metadata: SafeMetadata,
  raw: Record<string, unknown>,
): { value: unknown; path: string } | undefined {
  const standards = raw.standards;
  if (!Array.isArray(standards)) return undefined;
  const index =
    typeof metadata.standardId === "number"
      ? standards.findIndex(
          (item) => isRecord(item) && item.id === metadata.standardId,
        )
      : 0;
  const standard = standards[index];
  if (!isRecord(standard)) return undefined;
  const at = `inputs.standards.${index}`;
  const valueKey =
    typeof metadata.valueKey === "string" ? metadata.valueKey : "";
  if (valueKey === "uncertainty") {
    return { value: standard.uncertainty, path: `${at}.uncertainty` };
  }
  if (valueKey === "coverageFactor" || valueKey === "k") {
    return { value: standard.coverageFactor, path: `${at}.coverageFactor` };
  }
  if (valueKey === "drift")
    return { value: standard.drift, path: `${at}.drift` };
  const certifiedValues = standard.certifiedValues;
  if (!Array.isArray(certifiedValues)) return undefined;
  const certifiedIndex = certifiedValues.findIndex(
    (item) => isRecord(item) && nominalKey(item.nominal) === valueKey,
  );
  const certified = certifiedValues[certifiedIndex];
  if (isRecord(certified)) {
    return {
      value: certified.value,
      path: `${at}.certifiedValues.${certifiedIndex}.value`,
    };
  }
  const uncertaintyKey = valueKey.endsWith("_u") ? valueKey.slice(0, -2) : null;
  if (!uncertaintyKey) return undefined;
  const uncertaintyIndex = certifiedValues.findIndex(
    (item) => isRecord(item) && nominalKey(item.nominal) === uncertaintyKey,
  );
  const uncertain = certifiedValues[uncertaintyIndex];
  return isRecord(uncertain)
    ? {
        value: uncertain.uncertainty,
        path: `${at}.certifiedValues.${uncertaintyIndex}.uncertainty`,
      }
    : undefined;
}

function collectTable(
  input: TableInput,
  value: unknown,
  active: boolean,
  phases: CalibrationPhaseSnapshot | undefined,
  diagnostics: MethodDiagnostic[],
): TableValues | undefined {
  const report = (diagnostic: MethodDiagnostic) => {
    if (active) diagnostics.push(diagnostic);
  };
  if (!Array.isArray(value)) {
    if (value !== undefined && value !== null && value !== "") {
      report(
        errorDiagnostic(
          "PREVIEW_TABLE_NOT_ARRAY",
          `Preview input ${input.key} must be an array of rows`,
          `inputs.${input.key}`,
        ),
      );
    }
    return undefined;
  }
  const minRows = Math.max(input.minRows ?? 0, input.required ? 1 : 0);
  if (value.length < minRows) {
    report(
      errorDiagnostic(
        "PREVIEW_TABLE_ROW_COUNT_BELOW_MIN",
        `Preview table ${input.key} must contain at least ${minRows} rows`,
        `inputs.${input.key}`,
      ),
    );
  }
  if (input.maxRows !== undefined && value.length > input.maxRows) {
    report(
      errorDiagnostic(
        "PREVIEW_TABLE_ROW_COUNT_ABOVE_MAX",
        `Preview table ${input.key} must contain at most ${input.maxRows} rows`,
        `inputs.${input.key}`,
      ),
    );
  }
  const tableActivation = activationOf(input.metadata);
  const rows: Map<string, DecimalText>[] = [];
  for (const [rowIndex, row] of value.entries()) {
    const cells = new Map<string, DecimalText>();
    rows.push(cells);
    if (!isRecord(row)) {
      report(
        errorDiagnostic(
          "PREVIEW_TABLE_ROW_INVALID",
          `Preview table ${input.key} row ${rowIndex} must be an object`,
          `inputs.${input.key}.${rowIndex}`,
        ),
      );
      continue;
    }
    const record = toRecord(row);
    for (const column of input.columns) {
      const columnActive =
        active && isColumnActive(tableActivation, column.phase, phases);
      const cell = record[column.key];
      const path = `inputs.${input.key}.${rowIndex}.${column.key}`;
      if (isEmpty(cell)) {
        if (column.required && columnActive) {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_TABLE_CELL_MISSING",
              `Preview table ${input.key} row ${rowIndex} is missing required column ${column.key}`,
              path,
            ),
          );
        }
        continue;
      }
      if (column.type !== "number") continue;
      const reading = readDecimal(cell);
      if (!reading.ok) {
        if (columnActive) {
          diagnostics.push(
            decimalDiagnostic(
              "PREVIEW_TABLE_CELL_NOT_DECIMAL",
              `Preview table ${input.key} row ${rowIndex} column ${column.key}`,
              path,
              reading.reason,
            ),
          );
        }
        continue;
      }
      cells.set(column.key, reading.text);
    }
  }
  return { rows };
}

export function collectEvaluationValues(
  inputs: readonly MethodInput[],
  raw: Record<string, unknown>,
  phases: CalibrationPhaseSnapshot | undefined,
  diagnostics: MethodDiagnostic[],
): EvaluationValues {
  const scalars = new Map<string, DecimalText>();
  const observations = new Map<string, readonly DecimalText[]>();
  const tables = new Map<string, TableValues>();

  for (const input of inputs) {
    const active = isActive(activationOf(input.metadata), phases);
    if (input.kind === "table") {
      const table = collectTable(
        input,
        raw[input.key],
        active,
        phases,
        diagnostics,
      );
      if (table) tables.set(input.key, table);
      continue;
    }
    if (!active) continue;

    if (
      input.kind === "scalar" &&
      input.metadata?.source === "variable_binding"
    ) {
      const bound = bindingValue(input.metadata, raw);
      if (bound === undefined || isEmpty(bound.value)) continue;
      const reading = readDecimal(bound.value);
      if (reading.ok) {
        scalars.set(input.key, reading.text);
      } else {
        diagnostics.push(
          decimalDiagnostic(
            "PREVIEW_INPUT_NOT_DECIMAL",
            `Preview value ${bound.path.slice("inputs.".length)} bound to ${input.key}`,
            bound.path,
            reading.reason,
          ),
        );
      }
      continue;
    }

    let value: unknown = raw[input.key];
    if (isEmpty(value)) {
      if (input.kind === "scalar" && input.defaultValue !== undefined) {
        value = input.defaultValue;
      } else {
        if (input.required) {
          diagnostics.push(
            errorDiagnostic(
              "REQUIRED_PREVIEW_INPUT_MISSING",
              `Required preview input ${input.key} is missing`,
              `inputs.${input.key}`,
            ),
          );
        }
        continue;
      }
    }

    switch (input.kind) {
      case "scalar": {
        const text = readScalar(input, value, diagnostics);
        if (text !== undefined) scalars.set(input.key, text);
        break;
      }
      case "select":
        if (typeof value !== "string") {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_SELECT_INPUT_NOT_TEXT",
              `Preview input ${input.key} must be a text option`,
              `inputs.${input.key}`,
            ),
          );
        } else if (!input.options.includes(value)) {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_SELECT_INPUT_INVALID_OPTION",
              `Preview input ${input.key} must be one of the configured options`,
              `inputs.${input.key}`,
            ),
          );
        }
        break;
      case "repeated_observation": {
        if (!Array.isArray(value)) {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_INPUT_NOT_ARRAY",
              `Preview input ${input.key} must be an array`,
              `inputs.${input.key}`,
            ),
          );
          break;
        }
        if (value.length < input.minCount) {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_OBSERVATION_COUNT_BELOW_MIN",
              `Preview input ${input.key} must contain at least ${input.minCount} observations`,
              `inputs.${input.key}`,
            ),
          );
          break;
        }
        if (input.maxCount !== undefined && value.length > input.maxCount) {
          diagnostics.push(
            errorDiagnostic(
              "PREVIEW_OBSERVATION_COUNT_ABOVE_MAX",
              `Preview input ${input.key} must contain at most ${input.maxCount} observations`,
              `inputs.${input.key}`,
            ),
          );
          break;
        }
        const series: DecimalText[] = [];
        let invalid = false;
        for (const [index, item] of value.entries()) {
          const reading = readDecimal(item);
          if (!reading.ok) {
            invalid = true;
            diagnostics.push(
              decimalDiagnostic(
                "PREVIEW_OBSERVATION_NOT_DECIMAL",
                `Preview observation ${input.key}[${index}]`,
                `inputs.${input.key}.${index}`,
                reading.reason,
              ),
            );
            continue;
          }
          series.push(reading.text);
        }
        if (!invalid) observations.set(input.key, series);
        break;
      }
      default:
        break;
    }
  }

  return { scalars, observations, tables };
}
