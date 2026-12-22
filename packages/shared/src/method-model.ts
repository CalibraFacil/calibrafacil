import {
  isStrictDecimalText,
  leadingDigitExponent,
  parseStrictDecimal,
  signOfDecimal,
} from "./decimal/exact";

export const MASS_UNITS = ["mg", "g", "kg"] as const;

export const METHOD_TABLE_COLUMN_TYPES = ["text", "number"] as const;

export const METHOD_TABLE_ROLES = [
  "calibration_points",
  "repeatability",
  "eccentricity",
] as const;

export type MethodTableRole = (typeof METHOD_TABLE_ROLES)[number];

export const METHOD_TABLE_COLUMN_ROLES = [
  "standard_value",
  "mass_standard_composition",
  "reading",
  "position",
  "condition",
] as const;

export type MethodTableColumnRole = (typeof METHOD_TABLE_COLUMN_ROLES)[number];

export const TABLE_ROLE_OF_COLUMN_ROLE: Readonly<
  Partial<Record<MethodTableColumnRole, MethodTableRole>>
> = {
  position: "eccentricity",
  condition: "repeatability",
};

export const METHOD_COLUMN_PHASES = ["before", "after", "always"] as const;

export const MASS_COMPOSITION_OPTION_SOURCES = [
  "certified_values",
  "composition_profiles",
] as const;

export const MASS_COMPOSITION_UNCERTAINTY_MODES = [
  "expanded_arithmetic",
  "standard_arithmetic",
] as const;

export const MASS_COMPOSITION_REFERENCE_BASES = [
  "certificate",
  "nominal_tolerance",
] as const;

export const MASS_COMPOSITION_QUANTITY_MODES = [
  "linear_per_item_then_rss",
  "profile_linear",
] as const;

export const METHOD_INPUT_FIELD_TYPES = [
  "text",
  "number",
  "select",
  "table",
] as const;

export const METHOD_INPUT_FIELD_SOURCES = ["manual", "asset_spec"] as const;

export const ECCENTRICITY_INDICATOR_VARIANTS = [
  "circular_platform",
  "road_scale",
] as const;

export const TABLE_STATISTICS = [
  "mean",
  "sample_stddev",
  "count",
  "min",
  "max",
] as const;

export const ENVIRONMENT_FIELDS = [
  "temperature",
  "humidity",
  "pressure",
] as const;

export const STANDARD_CHANNEL_PROPERTIES = [
  "value",
  "correction",
  "uncertainty",
  "coverageFactor",
  "drift",
] as const;

export const MEASUREMENT_MODEL_REPORTING_ROLES = [
  "primary_result",
  "measured_value",
  "auxiliary",
] as const;

export const FORMULA_REPORTING_ROLES = [
  "primary_result",
  "measured_value",
  "mean_indication",
  "reference_value",
  "expanded_uncertainty",
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
  "tolerance_lower_limit",
  "tolerance_upper_limit",
  "uncertainty_component",
  "auxiliary",
] as const;

export type FormulaReportingRole = (typeof FORMULA_REPORTING_ROLES)[number];

export type MeasurementModelReportingRole =
  (typeof MEASUREMENT_MODEL_REPORTING_ROLES)[number];

export const DEGREES_OF_FREEDOM_RULES = ["truncated", "fractional"] as const;

export type DegreesOfFreedomRule = (typeof DEGREES_OF_FREEDOM_RULES)[number];

export const DOMINANT_CONTRIBUTION_COVERAGES = [
  "distribution_factor",
  "student_t",
] as const;

export type DominantContributionCoverage =
  (typeof DOMINANT_CONTRIBUTION_COVERAGES)[number];

export const DOMINANT_DISTRIBUTIONS = [
  "rectangular",
  "triangular",
  "uShaped",
] as const;

export type DominantDistribution = (typeof DOMINANT_DISTRIBUTIONS)[number];

export const REPORTING_PHASES = ["before", "after"] as const;

export const FORMULA_REPORTING_GROUPS = [
  "calibration_result",
  "uncertainty_budget",
  "raw_calculation",
] as const;

export const ACCEPTANCE_CRITERION_SEVERITIES = [
  "info",
  "warning",
  "blocking",
] as const;

export const METHOD_VALIDATION_OPERATORS = [
  "<",
  "<=",
  ">",
  ">=",
  "==",
  "!=",
] as const;

export const METHOD_VALIDATION_SEVERITIES = ["error", "warning"] as const;

export const UNCERTAINTY_DISTRIBUTIONS = [
  "normal",
  "rectangular",
  "triangular",
  "u-shaped",
] as const;

export const METHOD_QUANTITY_KINDS = [
  "indication",
  "reference",
  "environment",
  "correction",
  "tolerance",
  "uncertainty",
  "resolution",
  "other",
] as const;

export const METHOD_UNCERTAINTY_KINDS = [
  "standard",
  "typeA",
  "normal",
  "rectangular",
  "triangular",
  "uShaped",
  "trapezoidal",
  "curvilinearTrapezoid",
  "custom",
  "measurementModel",
] as const;

export const METHOD_BOUNDED_UNCERTAINTY_KINDS = [
  "rectangular",
  "triangular",
  "uShaped",
  "trapezoidal",
  "curvilinearTrapezoid",
  "custom",
] as const;

export const METHOD_QUANTITY_RELATIONSHIP_KINDS = [
  "correlation",
  "covariance",
] as const;

export const CERTIFICATE_SECTION_DISPLAYS = ["full", "hidden"] as const;

export { isStrictDecimalText };

export function strictDecimalTextOf(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "string" && isStrictDecimalText(value)) return value;
  return null;
}

export function isDecimalStrictlyBetweenZeroAndOne(value: unknown): boolean {
  const text = strictDecimalTextOf(value);
  const exact = text === null ? null : parseStrictDecimal(text);
  return (
    exact !== null &&
    signOfDecimal(exact) > 0 &&
    leadingDigitExponent(exact) < 0
  );
}

export function isPositiveDecimal(value: unknown): boolean {
  const text = strictDecimalTextOf(value);
  const exact = text === null ? null : parseStrictDecimal(text);
  return exact !== null && signOfDecimal(exact) > 0;
}
