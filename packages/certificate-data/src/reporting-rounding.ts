import {
  formatAtDecimalPlaces,
  formatExpandedUncertainty,
  formatNaturalValue,
  formatOnReportGrid,
  reportGrid,
} from "@calibra-facil/shared/measurement-report";

import { fractionDigitsOf } from "./decimal-format.js";

export type RoundedMeasurement = {
  value: string;
  uncertainty: string | null;
  decimals: number;
};

function isUsable(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function roundMeasurementForReport(
  value: number | null | undefined,
  uncertainty: number | null | undefined,
): RoundedMeasurement | null {
  if (!isUsable(value)) return null;

  const grid = reportGrid(uncertainty);
  if (!grid) {
    const text = formatNaturalValue(value);
    return {
      value: text,
      uncertainty: null,
      decimals: fractionDigitsOf(Number(text.replace(",", "."))),
    };
  }

  return {
    value: formatOnReportGrid(value, grid) ?? "",
    uncertainty: formatExpandedUncertainty(uncertainty),
    decimals: grid.decimals,
  };
}

export function formatAtDecimals(
  value: number | null | undefined,
  decimals: number,
): string | null {
  if (!isUsable(value)) return null;
  return formatAtDecimalPlaces(value, decimals);
}
