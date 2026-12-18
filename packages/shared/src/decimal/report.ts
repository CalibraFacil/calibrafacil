import {
  decimalSeparator,
  formatLocale,
  formatNumber,
  groupSeparator,
} from "../format";
import {
  absoluteDecimal,
  fixedDecimalText,
  fractionDigitsOf,
  isZeroDecimal,
  leadingDigitExponent,
  normalizedDecimal,
  plainDecimalText,
  roundToExponent,
  roundToFractionDigits,
  roundToSignificantDigits,
  shiftDecimal,
  toExactDecimal,
  truncateToInteger,
  type ExactDecimal,
  type RoundingRule,
} from "./exact";

export const REPORT_ROUNDING: RoundingRule = "half-away-from-zero";

export const EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS = 2;

export const COMBINED_UNCERTAINTY_SIGNIFICANT_DIGITS =
  EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS + 1;

export const NATURAL_REPORT_DECIMALS = 6;

const MAX_RESOLUTION_DECIMALS = 12;

const INFINITE_REPORTED_DEGREES_OF_FREEDOM = 1_000_000n;

export const REPORTED_DEGREES_OF_FREEDOM_CAP = 100;

const INFINITE_DEGREES_OF_FREEDOM_TEXT = /^(?:\+?infinity|infinito|∞)$/i;

export type ReportGrid = {
  readonly uncertainty: ExactDecimal;
  readonly exponent: number;
  readonly decimals: number;
};

export type ReportedMeasurement = {
  readonly value: string;
  readonly uncertainty: string | null;
  readonly decimals: number;
};

export function readReportValue(value: unknown): ExactDecimal | null {
  const exact = toExactDecimal(value);
  return exact === null ? null : normalizedDecimal(exact);
}

const minusSigns = new Map<string, string>();

function minusSign(locale: string): string {
  const known = minusSigns.get(locale);
  if (known !== undefined) return known;
  const sample = formatNumber(-1, { decimals: 0, grouping: false });
  const sign = sample.slice(0, Math.max(0, sample.indexOf("1"))) || "-";
  minusSigns.set(locale, sign);
  return sign;
}

export function localizeDecimalText(plain: string): string {
  const locale = formatLocale();
  const negative = plain.startsWith("-");
  const unsigned = negative ? plain.slice(1) : plain;
  const localized = unsigned.replace(".", decimalSeparator(locale));
  return negative ? `${minusSign(locale)}${localized}` : localized;
}

function written(value: ExactDecimal, decimals: number): string {
  return localizeDecimalText(
    fixedDecimalText(value, decimals, REPORT_ROUNDING),
  );
}

export function decimalPlacesOf(value: unknown): number {
  const exact = readReportValue(value);
  return exact === null ? 0 : fractionDigitsOf(exact);
}

export function formatAtDecimalPlaces(
  value: unknown,
  decimals: number,
): string | null {
  const exact = readReportValue(value);
  return exact === null ? null : written(exact, decimals);
}

export function formatUpToDecimalPlaces(
  value: unknown,
  maxDecimals: number,
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const rounded = normalizedDecimal(
    roundToFractionDigits(exact, maxDecimals, REPORT_ROUNDING),
  );
  return written(rounded, fractionDigitsOf(rounded));
}

function grouped(plain: string): string {
  const locale = formatLocale();
  const negative = plain.startsWith("-");
  const unsigned = negative ? plain.slice(1) : plain;
  const [whole = "", fraction] = unsigned.split(".");
  const withGroups = whole.replace(
    /\B(?=(\d{3})+(?!\d))/g,
    groupSeparator(locale),
  );
  const point =
    fraction === undefined ? "" : `${decimalSeparator(locale)}${fraction}`;
  return `${negative ? minusSign(locale) : ""}${withGroups}${point}`;
}

export function formatGroupedUpToDecimalPlaces(
  value: unknown,
  maxDecimals: number,
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  return grouped(
    plainDecimalText(
      normalizedDecimal(
        roundToFractionDigits(exact, maxDecimals, REPORT_ROUNDING),
      ),
    ),
  );
}

export function formatGroupedAtDecimalPlaces(
  value: unknown,
  decimals: number,
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  return grouped(fixedDecimalText(exact, decimals, REPORT_ROUNDING));
}

export function formatNaturalValue(value: unknown): string | null {
  return formatUpToDecimalPlaces(value, NATURAL_REPORT_DECIMALS);
}

export function reportGrid(expandedUncertainty: unknown): ReportGrid | null {
  const exact = readReportValue(expandedUncertainty);
  if (exact === null || isZeroDecimal(exact)) return null;
  const uncertainty = roundToSignificantDigits(
    absoluteDecimal(exact),
    EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS,
    REPORT_ROUNDING,
  );
  const exponent =
    leadingDigitExponent(uncertainty) -
    (EXPANDED_UNCERTAINTY_SIGNIFICANT_DIGITS - 1);
  return { uncertainty, exponent, decimals: Math.max(0, -exponent) };
}

export function formatExpandedUncertainty(
  expandedUncertainty: unknown,
): string | null {
  const grid = reportGrid(expandedUncertainty);
  return grid ? written(grid.uncertainty, grid.decimals) : null;
}

export function formatOnReportGrid(
  value: unknown,
  grid: ReportGrid | null,
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  if (!grid) return formatNaturalValue(exact);
  return written(
    roundToExponent(exact, grid.exponent, REPORT_ROUNDING),
    grid.decimals,
  );
}

export function roundMeasurementForReport(
  value: unknown,
  uncertainty: unknown,
): ReportedMeasurement | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const grid = reportGrid(uncertainty);
  if (!grid) {
    const rounded = normalizedDecimal(
      roundToFractionDigits(exact, NATURAL_REPORT_DECIMALS, REPORT_ROUNDING),
    );
    const decimals = fractionDigitsOf(rounded);
    return { value: written(rounded, decimals), uncertainty: null, decimals };
  }
  return {
    value: formatOnReportGrid(exact, grid) ?? "",
    uncertainty: written(grid.uncertainty, grid.decimals),
    decimals: grid.decimals,
  };
}

export function resolutionDecimalPlaces(resolution: unknown): number | null {
  const exact = readReportValue(resolution);
  if (exact === null || exact.negative || isZeroDecimal(exact)) return null;
  const decimals = fractionDigitsOf(exact);
  return decimals > MAX_RESOLUTION_DECIMALS ? null : decimals;
}

export function formatNominalPoint(
  value: unknown,
  options: { resolution?: unknown; grid?: ReportGrid | null } = {},
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const decimals = resolutionDecimalPlaces(options.resolution);
  if (decimals !== null) return written(exact, decimals);
  return formatOnReportGrid(exact, options.grid ?? null);
}

export function formatReading(
  value: unknown,
  options: { resolution?: unknown; grid?: ReportGrid | null } = {},
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const grid = options.grid ?? null;
  const recorded = Math.min(fractionDigitsOf(exact), NATURAL_REPORT_DECIMALS);
  const resolutionDecimals = resolutionDecimalPlaces(options.resolution);
  if (resolutionDecimals === null) {
    return grid && grid.decimals < recorded
      ? formatOnReportGrid(exact, grid)
      : formatNaturalValue(exact);
  }
  const decimals = grid
    ? Math.min(Math.max(resolutionDecimals, recorded), grid.decimals)
    : Math.max(resolutionDecimals, recorded);
  const rounded =
    grid && grid.exponent > 0
      ? roundToExponent(exact, grid.exponent, REPORT_ROUNDING)
      : exact;
  return written(rounded, decimals);
}

export function formatCombinedUncertainty(
  combinedUncertainty: unknown,
): string | null {
  const exact = readReportValue(combinedUncertainty);
  if (exact === null) return null;
  if (isZeroDecimal(exact)) return "0";
  const digits = COMBINED_UNCERTAINTY_SIGNIFICANT_DIGITS;
  const rounded = roundToSignificantDigits(exact, digits, REPORT_ROUNDING);
  const exponent = leadingDigitExponent(rounded) - (digits - 1);
  return written(rounded, Math.max(0, -exponent));
}

export function formatCoverageFactor(coverageFactor: unknown): string | null {
  return formatAtDecimalPlaces(coverageFactor, 2);
}

export function formatEffectiveDegreesOfFreedom(value: unknown): string | null {
  if (
    typeof value === "string" &&
    INFINITE_DEGREES_OF_FREEDOM_TEXT.test(value.trim())
  ) {
    return "∞";
  }
  if (value === Number.POSITIVE_INFINITY) return "∞";
  const exact = readReportValue(value);
  if (exact === null || exact.negative || isZeroDecimal(exact)) return null;
  const whole = truncateToInteger(exact);
  if (whole >= INFINITE_REPORTED_DEGREES_OF_FREEDOM) return "∞";
  const cap = BigInt(REPORTED_DEGREES_OF_FREEDOM_CAP);
  if (whole > cap || (whole === cap && exact.exponent < 0)) {
    return `>${REPORTED_DEGREES_OF_FREEDOM_CAP}`;
  }
  return whole.toString();
}

export function isProbabilityText(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const exact = readReportValue(value);
  return (
    exact !== null &&
    !exact.negative &&
    !isZeroDecimal(exact) &&
    leadingDigitExponent(exact) < 0
  );
}

export function formatCoveragePercent(probability: unknown): string | null {
  const exact = readReportValue(probability);
  if (exact === null) return null;
  const percent = normalizedDecimal(shiftDecimal(exact, 2));
  return written(percent, fractionDigitsOf(percent));
}
