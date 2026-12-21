import {
  decimalSeparator,
  formatLocale,
  formatNumber,
  groupSeparator,
} from "../format";
import {
  absoluteDecimal,
  canonicalDecimalText,
  compareDecimals,
  fixedDecimalText,
  fractionDigitsOf,
  isZeroDecimal,
  leadingDigitExponent,
  multiplyDecimals,
  normalizedDecimal,
  plainDecimalText,
  roundToExponent,
  roundToFractionDigits,
  roundToSignificantDigits,
  sameDecimalValue,
  shiftDecimal,
  subtractDecimals,
  toExactDecimal,
  truncateToInteger,
  type ExactDecimal,
  type RoundingRule,
} from "./exact";

export const REPORT_ROUNDING: RoundingRule = "half-even";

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

export function formatAsRecorded(value: unknown): string | null {
  const exact = toExactDecimal(value);
  return exact === null ? null : written(exact, Math.max(0, -exact.exponent));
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

export function nominalPointDecimalText(
  value: unknown,
  options: { resolution?: unknown; grid?: ReportGrid | null } = {},
): string | null {
  const exact = readReportValue(value);
  if (exact === null) return null;
  const decimals = resolutionDecimalPlaces(options.resolution);
  if (decimals !== null) {
    return fixedDecimalText(exact, decimals, REPORT_ROUNDING);
  }
  const grid = options.grid ?? null;
  if (grid) {
    return fixedDecimalText(
      roundToExponent(exact, grid.exponent, REPORT_ROUNDING),
      grid.decimals,
      REPORT_ROUNDING,
    );
  }
  const rounded = normalizedDecimal(
    roundToFractionDigits(exact, NATURAL_REPORT_DECIMALS, REPORT_ROUNDING),
  );
  return fixedDecimalText(rounded, fractionDigitsOf(rounded), REPORT_ROUNDING);
}

export function formatNominalPoint(
  value: unknown,
  options: { resolution?: unknown; grid?: ReportGrid | null } = {},
): string | null {
  const text = nominalPointDecimalText(value, options);
  return text === null ? null : localizeDecimalText(text);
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

export const COVERAGE_FACTOR_REPORT_DECIMALS = 2;

export function reportedCoverageFactorText(
  coverageFactor: unknown,
): string | null {
  const exact = readReportValue(coverageFactor);
  return exact === null
    ? null
    : fixedDecimalText(exact, COVERAGE_FACTOR_REPORT_DECIMALS, REPORT_ROUNDING);
}

export function formatCoverageFactor(coverageFactor: unknown): string | null {
  const text = reportedCoverageFactorText(coverageFactor);
  return text === null ? null : localizeDecimalText(text);
}

export const INFINITE_DEGREES_OF_FREEDOM_SYMBOL = "∞";

export const ABOVE_CAP_DEGREES_OF_FREEDOM_TEXT = `>${REPORTED_DEGREES_OF_FREEDOM_CAP}`;

const MAX_REPORTED_DEGREES_OF_FREEDOM_DECIMALS = 4;

type DegreesOfFreedomReading =
  | { kind: "infinite" }
  | { kind: "finite"; value: ExactDecimal };

function readDegreesOfFreedom(value: unknown): DegreesOfFreedomReading | null {
  if (
    (typeof value === "string" &&
      INFINITE_DEGREES_OF_FREEDOM_TEXT.test(value.trim())) ||
    value === Number.POSITIVE_INFINITY
  ) {
    return { kind: "infinite" };
  }
  const exact = readReportValue(value);
  if (exact === null || exact.negative || isZeroDecimal(exact)) return null;
  if (truncateToInteger(exact) >= INFINITE_REPORTED_DEGREES_OF_FREEDOM) {
    return { kind: "infinite" };
  }
  return { kind: "finite", value: exact };
}

function isAboveReportedCap(value: ExactDecimal): boolean {
  const whole = truncateToInteger(value);
  const cap = BigInt(REPORTED_DEGREES_OF_FREEDOM_CAP);
  return whole > cap || (whole === cap && value.exponent < 0);
}

export function formatEffectiveDegreesOfFreedom(value: unknown): string | null {
  const reading = readDegreesOfFreedom(value);
  if (reading === null) return null;
  if (reading.kind === "infinite") return INFINITE_DEGREES_OF_FREEDOM_SYMBOL;
  if (isAboveReportedCap(reading.value)) {
    return ABOVE_CAP_DEGREES_OF_FREEDOM_TEXT;
  }
  return truncateToInteger(reading.value).toString();
}

export function formatStatedDegreesOfFreedom(stated: string): string {
  return stated === INFINITE_DEGREES_OF_FREEDOM_SYMBOL ||
    stated === ABOVE_CAP_DEGREES_OF_FREEDOM_TEXT
    ? stated
    : localizeDecimalText(stated);
}

export const COVERAGE_RELATION_RELATIVE_TOLERANCE_EXPONENT = -12;

export const INFINITE_DEGREES_OF_FREEDOM_ARGUMENT = "Infinity";

export const FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM = 9;

export type FixedFactorBasis = "normal" | "student_t";

export type CoverageFactorOf = (
  probability: string,
  degreesOfFreedom: string,
) => string | null;

export type CoverageFacts = {
  coverage:
    | { kind: "probability"; probability: string }
    | { kind: "factor"; factor: string | null; probability: string };
  coverageFactor: unknown;
  combinedStandardUncertainty: unknown;
  expandedUncertainty: unknown;
  effectiveDegreesOfFreedom: unknown;
};

export type StatedCoverage = {
  coverageFactor: string;
  effectiveDegreesOfFreedom: string | null;
};

export type CoverageFactRole =
  | "coverage_factor"
  | "combined_standard_uncertainty"
  | "expanded_uncertainty"
  | "effective_degrees_of_freedom";

export type CoverageRelationFailure =
  | { relation: "uncomputed"; role: CoverageFactRole }
  | {
      relation: "expanded_uncertainty";
      expandedUncertainty: string;
      coverageFactorTimesCombined: string;
    }
  | {
      relation: "declared_factor";
      coverageFactor: string;
      declaredFactor: string;
    }
  | {
      relation: "coverage_factor";
      coverageFactor: string;
      expectedCoverageFactor: string;
      probability: string;
      effectiveDegreesOfFreedom: string;
    }
  | {
      relation: "fixed_coverage_factor";
      basis: FixedFactorBasis;
      coverageFactor: string;
      requiredCoverageFactor: string;
      probability: string;
      effectiveDegreesOfFreedom: string;
    };

export type StatedCoverageResult =
  | { ok: true; stated: StatedCoverage }
  | { ok: false; failure: CoverageRelationFailure };

function failed(failure: CoverageRelationFailure): StatedCoverageResult {
  return { ok: false, failure };
}

function withinRelationTolerance(
  stated: ExactDecimal,
  computed: ExactDecimal,
): boolean {
  const difference = absoluteDecimal(subtractDecimals(stated, computed));
  const bound = shiftDecimal(
    absoluteDecimal(computed),
    COVERAGE_RELATION_RELATIVE_TOLERANCE_EXPONENT,
  );
  return compareDecimals(difference, bound) <= 0;
}

function roundedFactorAt(
  coverageFactorOf: CoverageFactorOf,
  probability: string,
  degreesOfFreedom: string,
): string | null {
  let factor: string | null;
  try {
    factor = coverageFactorOf(probability, degreesOfFreedom);
  } catch {
    return null;
  }
  return factor === null ? null : reportedCoverageFactorText(factor);
}

function fixedFactorBasis(reading: DegreesOfFreedomReading): {
  basis: FixedFactorBasis;
  degreesOfFreedom: string;
} {
  if (reading.kind === "infinite") {
    return {
      basis: "normal",
      degreesOfFreedom: INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
    };
  }
  const whole = truncateToInteger(reading.value);
  if (whole >= BigInt(FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM)) {
    return {
      basis: "normal",
      degreesOfFreedom: INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
    };
  }
  return {
    basis: "student_t",
    degreesOfFreedom:
      whole >= 1n ? whole.toString() : canonicalDecimalText(reading.value),
  };
}

function checkFixedFactor(
  stated: string,
  probability: string,
  reading: DegreesOfFreedomReading,
  coverageFactorOf: CoverageFactorOf,
): CoverageRelationFailure | null {
  const { basis, degreesOfFreedom } = fixedFactorBasis(reading);
  const required = roundedFactorAt(
    coverageFactorOf,
    probability,
    degreesOfFreedom,
  );
  const k = readReportValue(stated);
  const needed = readReportValue(required);
  if (k !== null && needed !== null && compareDecimals(k, needed) >= 0) {
    return null;
  }
  return {
    relation: "fixed_coverage_factor",
    basis,
    coverageFactor: stated,
    requiredCoverageFactor: required ?? "",
    probability,
    effectiveDegreesOfFreedom:
      reading.kind === "infinite"
        ? INFINITE_DEGREES_OF_FREEDOM_SYMBOL
        : basis === "normal"
          ? canonicalDecimalText(truncatedDegreesOfFreedom(reading.value, 0))
          : degreesOfFreedom,
  };
}

function truncatedDegreesOfFreedom(
  value: ExactDecimal,
  decimals: number,
): ExactDecimal {
  return roundToFractionDigits(value, decimals, "toward-zero");
}

function statedDegreesOfFreedom(
  reading: DegreesOfFreedomReading,
  stated: string,
  probability: string,
  coverageFactorOf: CoverageFactorOf,
):
  | { ok: true; text: string }
  | { ok: false; expected: string | null; text: string } {
  if (reading.kind === "infinite") {
    const expected = roundedFactorAt(
      coverageFactorOf,
      probability,
      INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
    );
    return expected === stated
      ? { ok: true, text: INFINITE_DEGREES_OF_FREEDOM_SYMBOL }
      : { ok: false, expected, text: INFINITE_DEGREES_OF_FREEDOM_SYMBOL };
  }
  if (isAboveReportedCap(reading.value)) {
    const normal = roundedFactorAt(
      coverageFactorOf,
      probability,
      INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
    );
    const atCap = roundedFactorAt(
      coverageFactorOf,
      probability,
      String(REPORTED_DEGREES_OF_FREEDOM_CAP),
    );
    const text = ABOVE_CAP_DEGREES_OF_FREEDOM_TEXT;
    if (normal === null || atCap === null) {
      return { ok: false, expected: null, text };
    }
    const k = readReportValue(stated);
    const low = readReportValue(normal);
    const high = readReportValue(atCap);
    if (k === null || low === null || high === null) {
      return { ok: false, expected: null, text };
    }
    if (compareDecimals(k, low) >= 0 && compareDecimals(k, high) <= 0) {
      return { ok: true, text };
    }
    return {
      ok: false,
      expected: compareDecimals(k, low) < 0 ? normal : atCap,
      text,
    };
  }
  const whole = truncatedDegreesOfFreedom(reading.value, 0);
  const wholeText = plainDecimalText(whole);
  let firstExpected: string | null = null;
  let previous: ExactDecimal | null = null;
  for (
    let decimals = 0;
    decimals <= MAX_REPORTED_DEGREES_OF_FREEDOM_DECIMALS;
    decimals += 1
  ) {
    const candidate = truncatedDegreesOfFreedom(reading.value, decimals);
    if (previous !== null && sameDecimalValue(candidate, previous)) continue;
    previous = candidate;
    if (isZeroDecimal(candidate)) continue;
    const text = fixedDecimalText(candidate, decimals, "toward-zero");
    const expected = roundedFactorAt(coverageFactorOf, probability, text);
    if (firstExpected === null) firstExpected = expected;
    if (expected === stated) return { ok: true, text };
  }
  return { ok: false, expected: firstExpected, text: wholeText };
}

export function checkStatedCoverage(
  facts: CoverageFacts,
  coverageFactorOf: CoverageFactorOf,
): StatedCoverageResult {
  const declared =
    facts.coverage.kind === "factor" && facts.coverage.factor !== null
      ? readReportValue(facts.coverage.factor)
      : null;
  const recordedFactor = readReportValue(facts.coverageFactor);
  const factor =
    recordedFactor ?? (facts.coverage.kind === "factor" ? declared : null);
  if (factor === null) {
    return failed({ relation: "uncomputed", role: "coverage_factor" });
  }
  const combined = readReportValue(facts.combinedStandardUncertainty);
  if (combined === null) {
    return failed({
      relation: "uncomputed",
      role: "combined_standard_uncertainty",
    });
  }
  const expanded = readReportValue(facts.expandedUncertainty);
  if (expanded === null) {
    return failed({ relation: "uncomputed", role: "expanded_uncertainty" });
  }
  const product = multiplyDecimals(factor, combined);
  if (!withinRelationTolerance(expanded, product)) {
    return failed({
      relation: "expanded_uncertainty",
      expandedUncertainty: canonicalDecimalText(expanded),
      coverageFactorTimesCombined: canonicalDecimalText(product),
    });
  }
  const stated = fixedDecimalText(
    factor,
    COVERAGE_FACTOR_REPORT_DECIMALS,
    REPORT_ROUNDING,
  );

  if (facts.coverage.kind === "factor") {
    if (declared !== null && !sameDecimalValue(factor, declared)) {
      return failed({
        relation: "declared_factor",
        coverageFactor: canonicalDecimalText(factor),
        declaredFactor: canonicalDecimalText(declared),
      });
    }
    const reading = readDegreesOfFreedom(facts.effectiveDegreesOfFreedom);
    if (reading === null) {
      return failed({
        relation: "uncomputed",
        role: "effective_degrees_of_freedom",
      });
    }
    const shortfall = checkFixedFactor(
      stated,
      facts.coverage.probability,
      reading,
      coverageFactorOf,
    );
    if (shortfall !== null) return failed(shortfall);
    return {
      ok: true,
      stated: {
        coverageFactor: stated,
        effectiveDegreesOfFreedom: formatEffectiveDegreesOfFreedom(
          facts.effectiveDegreesOfFreedom,
        ),
      },
    };
  }

  const reading = readDegreesOfFreedom(facts.effectiveDegreesOfFreedom);
  if (reading === null) {
    return failed({
      relation: "uncomputed",
      role: "effective_degrees_of_freedom",
    });
  }
  const probability = facts.coverage.probability;
  const dof = statedDegreesOfFreedom(
    reading,
    stated,
    probability,
    coverageFactorOf,
  );
  if (!dof.ok) {
    return failed({
      relation: "coverage_factor",
      coverageFactor: stated,
      expectedCoverageFactor: dof.expected ?? "",
      probability,
      effectiveDegreesOfFreedom: dof.text,
    });
  }
  return {
    ok: true,
    stated: { coverageFactor: stated, effectiveDegreesOfFreedom: dof.text },
  };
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

export function approximateCoveragePercent(
  probability: unknown,
): string | null {
  const exact = readReportValue(probability);
  if (exact === null || exact.negative || isZeroDecimal(exact)) return null;
  return truncateToInteger(shiftDecimal(exact, 2)).toString();
}

export function formatCoveragePercent(probability: unknown): string | null {
  const exact = readReportValue(probability);
  if (exact === null) return null;
  const percent = normalizedDecimal(shiftDecimal(exact, 2));
  return written(percent, fractionDigitsOf(percent));
}
