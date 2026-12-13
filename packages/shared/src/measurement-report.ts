/**
 * How a calibration result's numbers are written wherever the product states
 * them: the certificate's results table, the record's "Resultados por ponto"
 * and its uncertainty budget. One module so the lab app and the certificate
 * cannot disagree about a digit. Presentation only: nothing here feeds a
 * calculation, and the engine's stored values are never changed.
 *
 * The rules, each with its reference:
 *
 * 1. Expanded uncertainty U: two significant digits, rounded to nearest,
 *    and the trailing zero that rounding produces is kept (U = 0,000899841
 *    prints "0,00090", never "0,0009", which would claim one digit).
 *    NIT-DICLA-021 Rev. 10 A.6.3 ("no máximo dois algarismos
 *    significativos"; ILAC-P14 says the same); the product always uses two.
 *
 * 2. The measurement result (the error of indication, a mean, the reference
 *    value beside it) is rounded to the decimal place of U's last
 *    significant digit, its zeros kept: E = 0,000094 with U = 0,00090 prints
 *    "0,00009". NIT-DICLA-021 A.6.3 ("arredondado para o último algarismo
 *    significativo do valor da incerteza expandida"), GUM (JCGM 100) 7.2.6.
 *    Without a usable U there is no grid: the value keeps its own digits, at
 *    most six decimals, and is never padded.
 *
 * 3. A reading (an indication the instrument displayed) is written at the
 *    instrument's resolution: a 0,0001 g balance that read 10 shows
 *    "10,0000", because the display showed those zeros. It never gets more
 *    decimals than that (a reading has no digit below the resolution) and is
 *    rounded to U's place when U's grid is coarser (rule 2). When the
 *    resolution is not known it keeps its own digits: no zero is invented.
 *
 * 4. Combined standard uncertainty u_c, wherever it is shown next to U: one
 *    significant digit more than U (three), zeros kept, so k·u_c reproduces
 *    the stated U within its rounding (u_c = 0,000109 g, k = 2,02:
 *    2,02 × 0,000109 = 0,000220 → U = 0,00022 g). GUM 7.2.6 (enough digits
 *    to avoid rounding errors in later calculations).
 *
 * 5. Effective degrees of freedom ν_eff: the integer the t table is entered
 *    with, the fraction TRUNCATED, never rounded (138,74 → 138). GUM
 *    (JCGM 100) G.4.1 and G.6.4: a fractional ν_eff is truncated to the next
 *    lower integer. It is also exactly what the engine did: the methods'
 *    `student_t_inverse_2t(α, ν)` takes `Math.trunc(ν)` before the quantile
 *    (packages/math-engine/src/evaluator/evaluate.ts), so the k on the same
 *    line is the t-quantile at the printed ν. (The measurement-model path,
 *    `coverageFactorForProbability`, evaluates k at the real ν; the printed
 *    ν is still the truncated one, per G.4.1.) A ν at or above 10⁶ prints
 *    "∞": the methods write 10⁹ for a budget without a Type A term, and k is
 *    then 2,00 to every printed digit.
 *
 * 6. The coverage factor k: two decimals ("2,02"), as NIT-DICLA-021 A.6.2's
 *    "k = XX" is filled in on every certificate the product prints.
 *
 * All text is pt-BR, decimal comma, no thousands grouping (a column of
 * results is read digit by digit), and a value that rounds to zero is "0,00…"
 * without a sign.
 */

import { formatNumber } from "./format";
import { roundToSignificantDigits } from "./scope-compliance";

/** Rule 1: significant digits of the expanded uncertainty. */
export const EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS = 2;

/** Rule 4: one more than U's. */
export const COMBINED_UNCERTAINTY_SIGNIFICANT_DIGITS =
  EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS + 1;

/** Rule 5: at and above this ν_eff is printed "∞". */
export const INFINITE_DEGREES_OF_FREEDOM = 1e6;

/** Without a grid a value keeps its own digits, at most this many decimals. */
const MAX_NATURAL_DECIMALS = 6;

/** Decimal places past which a resolution is float dust, not a resolution. */
const MAX_RESOLUTION_DECIMALS = 12;

function isUsable(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Fractional decimal digits a number is written with, correct for
 * scientific notation: 0.0001 → 4, 5e-7 → 7, 9999.99 → 2, 10 → 0.
 */
export function decimalPlacesOf(value: number): number {
  if (!Number.isFinite(value) || Number.isInteger(value)) return 0;
  const exponential = Math.abs(value).toExponential();
  const eIndex = exponential.indexOf("e");
  const mantissa = exponential.slice(0, eIndex);
  const exponent = Number(exponential.slice(eIndex + 1));
  const dotIndex = mantissa.indexOf(".");
  const fractionLength = dotIndex === -1 ? 0 : mantissa.length - dotIndex - 1;
  return Math.max(0, fractionLength - exponent);
}

/**
 * At exactly `decimals` places in the active locale, no grouping, and never a
 * signed zero: -0,0000012 at five places is "0,00000", not "-0,00000".
 */
export function formatAtDecimalPlaces(value: number, decimals: number): string {
  const text = formatNumber(value, { decimals, grouping: false });
  return /^-0(?:[.,]0*)?$/.test(text) ? text.slice(1) : text;
}

/** Rounds onto a power of ten above the units (U = 120 → nearest ten). */
function roundToExponent(value: number, exponent: number): number {
  if (exponent <= 0) return value;
  const step = 10 ** exponent;
  return Math.round(value / step) * step;
}

function lastSignificantExponent(value: number, digits: number): number {
  return Math.floor(Math.log10(Math.abs(value))) - (digits - 1);
}

/**
 * The reporting grid U sets (rules 1 and 2): U at two significant digits,
 * the exponent of its last significant digit and the decimal places that
 * makes. U = 0,00021904 → { uncertainty: 0,00022, exponent: -5, decimals: 5 };
 * U = 123 → { uncertainty: 120, exponent: 1, decimals: 0 }. Null when U is
 * missing, zero or not finite: there is then no rule to apply.
 */
export type ReportGrid = {
  uncertainty: number;
  exponent: number;
  decimals: number;
};

export function reportGrid(
  expandedUncertainty: number | null | undefined,
): ReportGrid | null {
  if (!isUsable(expandedUncertainty) || expandedUncertainty === 0) return null;
  const uncertainty = roundToSignificantDigits(
    Math.abs(expandedUncertainty),
    EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS,
  );
  // Rounding can carry into the next decade (0,000996 → 0,0010): take the
  // exponent from the rounded value, so "0,0010" keeps two digits.
  const exponent = lastSignificantExponent(
    uncertainty,
    EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS,
  );
  return { uncertainty, exponent, decimals: Math.max(0, -exponent) };
}

/** Rule 1: U at two significant digits, its zeros kept. Null without U. */
export function formatExpandedUncertainty(
  expandedUncertainty: number | null | undefined,
): string | null {
  const grid = reportGrid(expandedUncertainty);
  return grid ? formatAtDecimalPlaces(grid.uncertainty, grid.decimals) : null;
}

/**
 * A value with its own digits, at most six decimals, never padded (the
 * fallback of rule 2 when there is no U): 0.30000000000000004 → "0,3".
 */
export function formatNaturalValue(value: number): string {
  const capFactor = 10 ** MAX_NATURAL_DECIMALS;
  const capped = Math.round(value * capFactor) / capFactor;
  return formatAtDecimalPlaces(capped, decimalPlacesOf(capped));
}

/**
 * Rule 2: a result (or a sibling number of its row) on U's grid. Null for a
 * missing value; its own digits when there is no grid.
 */
export function formatOnReportGrid(
  value: number | null | undefined,
  grid: ReportGrid | null,
): string | null {
  if (!isUsable(value)) return null;
  if (!grid) return formatNaturalValue(value);
  return formatAtDecimalPlaces(
    roundToExponent(value, grid.exponent),
    grid.decimals,
  );
}

/**
 * The decimal places a resolution (scale interval) is written with, null
 * when it is not a positive finite number: 0.0001 → 4, 0.5 → 1, 5 → 0.
 */
export function resolutionDecimalPlaces(
  resolution: number | null | undefined,
): number | null {
  if (!isUsable(resolution) || resolution <= 0) return null;
  const decimals = decimalPlacesOf(resolution);
  return decimals > MAX_RESOLUTION_DECIMALS ? null : decimals;
}

/**
 * Rule 3: a reading at the instrument's resolution. `grid` (U of the same
 * row) only ever removes decimals. A recorded digit below the resolution is
 * kept, not hidden (the resolution on file may be wrong; the reading isn't).
 */
export function formatReading(
  value: number | null | undefined,
  options: { resolution?: number | null; grid?: ReportGrid | null } = {},
): string | null {
  if (!isUsable(value)) return null;
  const grid = options.grid ?? null;
  const recorded = Math.min(decimalPlacesOf(value), MAX_NATURAL_DECIMALS);
  const resolutionDecimals = resolutionDecimalPlaces(options.resolution);
  if (resolutionDecimals === null) {
    // No resolution: its own digits, rounded to the grid when that is coarser.
    return grid && grid.decimals < recorded
      ? formatOnReportGrid(value, grid)
      : formatNaturalValue(value);
  }
  let decimals = Math.max(resolutionDecimals, recorded);
  if (grid) decimals = Math.min(decimals, grid.decimals);
  const rounded =
    grid && grid.exponent > 0 ? roundToExponent(value, grid.exponent) : value;
  return formatAtDecimalPlaces(rounded, decimals);
}

/**
 * Rule 4: u_c at three significant digits, zeros kept
 * (0,00010853 → "0,000109"; 0,00045 → "0,000450"). Null when missing.
 */
export function formatCombinedUncertainty(
  combinedUncertainty: number | null | undefined,
): string | null {
  if (!isUsable(combinedUncertainty)) return null;
  if (combinedUncertainty === 0) return "0";
  const digits = COMBINED_UNCERTAINTY_SIGNIFICANT_DIGITS;
  const rounded = roundToSignificantDigits(combinedUncertainty, digits);
  const exponent = lastSignificantExponent(rounded, digits);
  return formatAtDecimalPlaces(rounded, Math.max(0, -exponent));
}

/**
 * Rule 5: ν_eff as the t table is entered with, truncated (138,74 → "138"),
 * "∞" from 10⁶ up. Null when missing or not positive.
 */
export function formatEffectiveDegreesOfFreedom(
  effectiveDegreesOfFreedom: number | null | undefined,
): string | null {
  if (typeof effectiveDegreesOfFreedom !== "number") return null;
  if (Number.isNaN(effectiveDegreesOfFreedom)) return null;
  if (effectiveDegreesOfFreedom >= INFINITE_DEGREES_OF_FREEDOM) return "∞";
  if (!(effectiveDegreesOfFreedom > 0)) return null;
  return String(Math.trunc(effectiveDegreesOfFreedom));
}

/** Rule 6: k at two decimals ("2,02"). Null when missing. */
export function formatCoverageFactorValue(
  coverageFactor: number | null | undefined,
): string | null {
  return isUsable(coverageFactor)
    ? formatAtDecimalPlaces(coverageFactor, 2)
    : null;
}

/** The part of a method formula the role lookups below read. */
export type ReportedFormulaLike = {
  outputKey: string;
  expression?: string | null;
  reporting?: { role?: string | null } | null;
};

function referencesKey(expression: string, key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w.])${escaped}(?![\\w.])`).test(expression);
}

/**
 * The outputs that hold ν_eff: ν has no reporting role of its own (methods
 * declare it "auxiliary"), so it is the auxiliary output a coverage-factor
 * formula reads (`student_t_inverse_2t(0.0455, veff)` → "veff").
 */
export function effectiveDegreesOfFreedomKeys(
  formulas: ReadonlyArray<ReportedFormulaLike>,
): Set<string> {
  const coverage = formulas.filter(
    (formula) => formula.reporting?.role === "coverage_factor",
  );
  const keys = new Set<string>();
  for (const formula of formulas) {
    if (formula.reporting?.role !== "auxiliary") continue;
    if (
      coverage.some((factor) =>
        referencesKey(factor.expression ?? "", formula.outputKey),
      )
    ) {
      keys.add(formula.outputKey);
    }
  }
  return keys;
}

/**
 * The outputs that hold u_c: the formula an expanded-uncertainty formula
 * multiplies (`fator_k * u_combinada` → "u_combinada"), the coverage factor
 * itself excepted.
 */
export function combinedUncertaintyKeys(
  formulas: ReadonlyArray<ReportedFormulaLike>,
): Set<string> {
  const expanded = formulas.filter(
    (formula) => formula.reporting?.role === "expanded_uncertainty",
  );
  const keys = new Set<string>();
  for (const formula of formulas) {
    const role = formula.reporting?.role;
    if (role === "coverage_factor" || role === "expanded_uncertainty") continue;
    if (
      expanded.some((uncertainty) =>
        referencesKey(uncertainty.expression ?? "", formula.outputKey),
      )
    ) {
      keys.add(formula.outputKey);
    }
  }
  return keys;
}
