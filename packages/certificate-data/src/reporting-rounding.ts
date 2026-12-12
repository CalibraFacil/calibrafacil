/**
 * How a measured value and its expanded uncertainty are rounded FOR PRINTING.
 *
 * This is the correctness fix that motivated replacing the lab-authored
 * templates. The rule is normative, not cosmetic:
 *
 *   NIT-DICLA-021 Rev. 10, A.6.3 — the expanded uncertainty is reported with
 *   at most TWO significant figures, and the measured value is rounded to the
 *   same decimal place as the last significant figure of the uncertainty.
 *   ILAC-P14 carries the same requirement.
 *
 * Under the XLSX path this was a `formatter: "number:N"` string in a manifest
 * the LAB authored, cell by cell. A mandatory reporting rule was, in practice,
 * whoever typed the spreadsheet's choice — and nothing checked it. Here it is
 * computed from the uncertainty itself, so a certificate cannot be issued with
 * a value quoted to more precision than its uncertainty supports.
 *
 * The arithmetic lives in `@calibra-facil/shared/measurement-report` (rules 1
 * and 2), the one formatter the lab app's record uses too, so the record and
 * the certificate print the same digits. This module keeps the certificate's
 * row-shaped API on top of it.
 *
 * Note the deliberate asymmetry with `roundToSignificantDigits` in
 * @calibra-facil/shared: that one exists to make the CMC *comparison* fair
 * (scope-compliance.ts). This one governs the printed document. They agree on
 * the uncertainty, but only this module also pins the VALUE's decimal place,
 * which is the half labs get wrong.
 */

import {
  formatAtDecimalPlaces,
  formatExpandedUncertainty,
  formatNaturalValue,
  formatOnReportGrid,
  reportGrid,
} from "@calibra-facil/shared/measurement-report";

import { fractionDigitsOf } from "./decimal-format.js";

export type RoundedMeasurement = {
  /** pt-BR formatted measured value, at the uncertainty's decimal place. */
  value: string;
  /** pt-BR formatted expanded uncertainty, at most two significant figures. */
  uncertainty: string | null;
  /**
   * Decimal places both were formatted to. Exposed so sibling columns in the
   * same row (error, mean indication, reference value) can be aligned to the
   * same place — a table where the error shows three decimals and its own
   * uncertainty shows two reads as though the error were the more precise
   * number, which inverts the meaning.
   */
  decimals: number;
};

function isUsable(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Rounds a value/uncertainty pair for the results table.
 *
 * `uncertainty` null, zero or non-finite means the rule cannot be applied —
 * a legitimate case (a row that reports no uncertainty at all), not an error.
 * The value then keeps its own precision (capped at six decimals, never
 * padded) and `uncertainty` comes back null so the layout renders an empty
 * cell rather than a fabricated "0".
 */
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

/**
 * Formats a sibling number onto an already-decided decimal place. Returns
 * null for a missing value so the layout prints an empty cell instead of
 * "0", and never a signed zero ("-0,0000").
 */
export function formatAtDecimals(
  value: number | null | undefined,
  decimals: number,
): string | null {
  if (!isUsable(value)) return null;
  return formatAtDecimalPlaces(value, decimals);
}
