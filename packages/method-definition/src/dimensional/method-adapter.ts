import type { MethodEngine } from "../engine";
import type { MethodDraft } from "../types";
import {
  checkMethodDimensions,
  type DimensionalDiagnostic,
  type DimensionalFieldInput,
  type DimensionalFormulaInput,
} from "./check";

function collectFields(draft: MethodDraft): DimensionalFieldInput[] {
  const fields: DimensionalFieldInput[] = [];
  for (const input of draft.inputs) {
    if (input.kind === "scalar" || input.kind === "repeated_observation") {
      fields.push({ symbol: input.key, unit: input.unit });
    } else if (input.kind === "table") {
      for (const column of input.columns) {
        fields.push({ symbol: column.key, unit: column.unit });
      }
    }
  }
  return fields;
}

function collectQuantities(draft: MethodDraft): DimensionalFieldInput[] {
  const quantities: DimensionalFieldInput[] = [];
  for (const model of draft.measurementModels) {
    for (const quantity of model.quantities) {
      quantities.push({ symbol: quantity.symbol, unit: quantity.unit });
    }
  }
  return quantities;
}

function collectFormulas(draft: MethodDraft): DimensionalFormulaInput[] {
  const formulas: DimensionalFormulaInput[] = [];
  for (const formula of draft.formulas) {
    formulas.push({
      id: formula.key,
      expression: formula.expression,
      resultUnit: formula.outputUnit,
    });
  }
  for (const model of draft.measurementModels) {
    formulas.push({
      id: model.key,
      expression: model.expression,
      resultUnit: model.outputUnit,
      resultSymbol: model.measurand,
    });
  }
  return formulas;
}

export function checkMethodDraftDimensions(
  draft: MethodDraft,
  engine: MethodEngine,
): DimensionalDiagnostic[] {
  return checkMethodDimensions(
    {
      fields: collectFields(draft),
      quantities: collectQuantities(draft),
      formulas: collectFormulas(draft),
    },
    engine,
  );
}
