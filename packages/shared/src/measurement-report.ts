import { formatNumber } from "./format";
import { roundToSignificantDigits } from "./scope-compliance";

export const EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS = 2;

export const COMBINED_UNCERTAINTY_SIGNIFICANT_DIGITS =
  EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS + 1;

export const INFINITE_DEGREES_OF_FREEDOM = 1e6;

export const REPORTED_DEGREES_OF_FREEDOM_CAP = 100;

const MAX_NATURAL_DECIMALS = 6;

const MAX_RESOLUTION_DECIMALS = 12;

function isUsable(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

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

export function formatAtDecimalPlaces(value: number, decimals: number): string {
  const text = formatNumber(value, { decimals, grouping: false });
  return /^-0(?:[.,]0*)?$/.test(text) ? text.slice(1) : text;
}

function roundToExponent(value: number, exponent: number): number {
  if (exponent <= 0) return value;
  const step = 10 ** exponent;
  return Math.round(value / step) * step;
}

function lastSignificantExponent(value: number, digits: number): number {
  return Math.floor(Math.log10(Math.abs(value))) - (digits - 1);
}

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
  const exponent = lastSignificantExponent(
    uncertainty,
    EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS,
  );
  return { uncertainty, exponent, decimals: Math.max(0, -exponent) };
}

export function formatExpandedUncertainty(
  expandedUncertainty: number | null | undefined,
): string | null {
  const grid = reportGrid(expandedUncertainty);
  return grid ? formatAtDecimalPlaces(grid.uncertainty, grid.decimals) : null;
}

export function formatNaturalValue(value: number): string {
  const capFactor = 10 ** MAX_NATURAL_DECIMALS;
  const capped = Math.round(value * capFactor) / capFactor;
  return formatAtDecimalPlaces(capped, decimalPlacesOf(capped));
}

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

export function resolutionDecimalPlaces(
  resolution: number | null | undefined,
): number | null {
  if (!isUsable(resolution) || resolution <= 0) return null;
  const decimals = decimalPlacesOf(resolution);
  return decimals > MAX_RESOLUTION_DECIMALS ? null : decimals;
}

export function formatReading(
  value: number | null | undefined,
  options: { resolution?: number | null; grid?: ReportGrid | null } = {},
): string | null {
  if (!isUsable(value)) return null;
  const grid = options.grid ?? null;
  const recorded = Math.min(decimalPlacesOf(value), MAX_NATURAL_DECIMALS);
  const resolutionDecimals = resolutionDecimalPlaces(options.resolution);
  if (resolutionDecimals === null) {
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

function degreesOfFreedomOf(value: unknown): number | null {
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (/^(?:\+?infinity|infinito|∞)$/i.test(trimmed)) {
    return Number.POSITIVE_INFINITY;
  }
  if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(trimmed)) {
    return null;
  }
  const parsed = Number(trimmed.replace(",", "."));
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatEffectiveDegreesOfFreedom(
  effectiveDegreesOfFreedom: unknown,
): string | null {
  const dof = degreesOfFreedomOf(effectiveDegreesOfFreedom);
  if (dof === null) return null;
  if (dof >= INFINITE_DEGREES_OF_FREEDOM) return "∞";
  if (dof > REPORTED_DEGREES_OF_FREEDOM_CAP) {
    return `>${REPORTED_DEGREES_OF_FREEDOM_CAP}`;
  }
  if (!(dof > 0)) return null;
  return String(Math.trunc(dof));
}

export function formatNominalPoint(
  value: number | null | undefined,
  options: { resolution?: number | null; grid?: ReportGrid | null } = {},
): string | null {
  if (!isUsable(value)) return null;
  const decimals = resolutionDecimalPlaces(options.resolution);
  if (decimals !== null) return formatAtDecimalPlaces(value, decimals);
  return formatOnReportGrid(value, options.grid ?? null);
}

export function formatCoverageFactorValue(
  coverageFactor: number | null | undefined,
): string | null {
  return isUsable(coverageFactor)
    ? formatAtDecimalPlaces(coverageFactor, 2)
    : null;
}

export type ReportedFormulaLike = {
  outputKey: string;
  expression?: string | null;
  reporting?: { role?: string | null } | null;
};

function referencesKey(expression: string, key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w.])${escaped}(?![\\w.])`).test(expression);
}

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
