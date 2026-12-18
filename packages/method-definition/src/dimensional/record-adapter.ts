import {
  checkMethodDimensions,
  type CheckMethodDimensionsInput,
  type DimensionalDiagnostic,
  type DimensionalFieldInput,
  type DimensionalFormulaInput,
} from "./check";
import { isRecord } from "@calibra-facil/shared/record";
import type { MethodEngine } from "../engine";

export interface MethodDimensionalRecord {
  readonly dataFields?: unknown;
  readonly variableBindings?: unknown;
  readonly formulas?: unknown;
  readonly measurementModels?: unknown;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function unitOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export function dimensionalInputFromMethodRecord(
  record: MethodDimensionalRecord,
): CheckMethodDimensionsInput {
  const fields: DimensionalFieldInput[] = [];
  const quantities: DimensionalFieldInput[] = [];
  const formulas: DimensionalFormulaInput[] = [];

  if (Array.isArray(record.dataFields)) {
    for (const raw of record.dataFields) {
      if (!isRecord(raw)) continue;
      if (raw.type === "table" && Array.isArray(raw.columns)) {
        for (const column of raw.columns) {
          if (!isRecord(column)) continue;
          const columnKey = nonEmptyString(column.key);
          if (columnKey) {
            fields.push({ symbol: columnKey, unit: unitOrNull(column.unit) });
          }
        }
        continue;
      }
      const key = nonEmptyString(raw.key);
      if (key) fields.push({ symbol: key, unit: unitOrNull(raw.unit) });
    }
  }

  if (Array.isArray(record.measurementModels)) {
    for (const raw of record.measurementModels) {
      if (!isRecord(raw) || !Array.isArray(raw.quantities)) continue;
      for (const quantity of raw.quantities) {
        if (!isRecord(quantity)) continue;
        const symbol = nonEmptyString(quantity.symbol);
        if (symbol) {
          quantities.push({ symbol, unit: unitOrNull(quantity.unit) });
        }
      }
    }
  }

  if (Array.isArray(record.formulas)) {
    for (const raw of record.formulas) {
      if (!isRecord(raw)) continue;
      const id = nonEmptyString(raw.outputKey) ?? nonEmptyString(raw.key);
      const expression = nonEmptyString(raw.expression);
      if (id && expression) {
        formulas.push({
          id,
          expression,
          resultUnit: unitOrNull(raw.unit) ?? unitOrNull(raw.outputUnit),
        });
      }
    }
  }

  if (Array.isArray(record.measurementModels)) {
    for (const raw of record.measurementModels) {
      if (!isRecord(raw)) continue;
      const id = nonEmptyString(raw.key);
      const expression = nonEmptyString(raw.expression);
      if (id && expression) {
        formulas.push({
          id,
          expression,
          resultUnit: unitOrNull(raw.outputUnit),
          resultSymbol: nonEmptyString(raw.measurand),
        });
      }
    }
  }

  return { fields, quantities, formulas };
}

export function checkMethodRecordDimensions(
  record: MethodDimensionalRecord,
  engine: MethodEngine,
): DimensionalDiagnostic[] {
  return checkMethodDimensions(
    dimensionalInputFromMethodRecord(record),
    engine,
  );
}
