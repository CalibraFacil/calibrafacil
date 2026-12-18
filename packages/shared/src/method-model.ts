export const MASS_UNITS = ["mg", "g", "kg"] as const;

export const METHOD_TABLE_COLUMN_TYPES = ["text", "number"] as const;

export const METHOD_TABLE_COLUMN_ROLES = [
  "standard_value",
  "mass_standard_composition",
] as const;

export const METHOD_COLUMN_PHASES = ["before", "after", "always"] as const;

export const MASS_COMPOSITION_OPTION_SOURCES = [
  "certified_values",
  "composition_profiles",
] as const;

export const MASS_COMPOSITION_UNCERTAINTY_MODES = [
  "expanded_rss",
  "expanded_arithmetic",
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

export const FORMULA_REPORTING_ROLES = [
  "primary_result",
  "expanded_uncertainty",
  "coverage_factor",
  "conformity_margin",
  "conformity_verdict",
  "uncertainty_component",
  "auxiliary",
] as const;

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
  "custom",
] as const;

export const METHOD_BOUNDED_UNCERTAINTY_KINDS = [
  "rectangular",
  "triangular",
  "uShaped",
  "custom",
] as const;

export const METHOD_QUANTITY_RELATIONSHIP_KINDS = [
  "correlation",
  "covariance",
] as const;

export const CERTIFICATE_SECTION_DISPLAYS = ["full", "hidden"] as const;

const STRICT_DECIMAL_TEXT = /^-?(0|[1-9][0-9]*)(\.[0-9]+)?([eE][+-]?[0-9]+)?$/;

export function isStrictDecimalText(text: string): boolean {
  return STRICT_DECIMAL_TEXT.test(text);
}

export function strictDecimalTextOf(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : null;
  }
  if (typeof value === "string" && isStrictDecimalText(value)) return value;
  return null;
}

export function isDecimalStrictlyBetweenZeroAndOne(value: unknown): boolean {
  const text = strictDecimalTextOf(value);
  if (text === null || text.startsWith("-")) return false;
  const match = STRICT_DECIMAL_TEXT.exec(text);
  if (!match) return false;
  const whole = match[1] ?? "";
  const fraction = (match[2] ?? "").slice(1);
  const exponent = match[3] === undefined ? 0 : Number(match[3].slice(1));
  const digits = `${whole}${fraction}`.replace(/^0+/, "");
  if (digits === "") return false;
  const leadingZeros = `${whole}${fraction}`.length - digits.length;
  const leadingDigitExponent = whole.length - 1 - leadingZeros + exponent;
  return leadingDigitExponent < 0;
}
