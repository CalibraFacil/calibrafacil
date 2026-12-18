import {
  decimalSeparator,
  formatLocale,
  formatNumber,
} from "@calibra-facil/shared/format";

const REPORTED_UNCERTAINTY_SIGNIFICANT_DIGITS = 2;
const NATURAL_REPORT_DECIMALS = 6;
const MAX_RESOLUTION_DECIMALS = 12;
const INFINITE_REPORTED_DEGREES_OF_FREEDOM = 1_000_000n;
const REPORTED_DEGREES_OF_FREEDOM_CAP = 100n;

export type ExactDecimal = {
  readonly negative: boolean;
  readonly digits: bigint;
  readonly exponent: number;
};

const WRITTEN_DECIMAL =
  /^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/;

const MAX_WRITTEN_LENGTH = 4096;

function normalized(
  negative: boolean,
  digits: bigint,
  exponent: number,
): ExactDecimal {
  if (digits === 0n) return { negative: false, digits: 0n, exponent: 0 };
  let value = digits;
  let shift = exponent;
  while (value % 10n === 0n) {
    value /= 10n;
    shift += 1;
  }
  return { negative, digits: value, exponent: shift };
}

export function readReportDecimal(value: unknown): ExactDecimal | null {
  let written: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return null;
    written = String(value);
  } else if (typeof value === "string") {
    written = value.trim();
  } else {
    return null;
  }
  if (written.length === 0 || written.length > MAX_WRITTEN_LENGTH) return null;
  const match = WRITTEN_DECIMAL.exec(written);
  if (!match) return null;
  const whole = match[2] ?? "";
  const fraction = match[3] ?? match[4] ?? "";
  const exponent = Number(match[5] ?? "0");
  if (!Number.isSafeInteger(exponent)) return null;
  const digitText = `${whole}${fraction}`.replace(/^0+(?=\d)/, "");
  return normalized(
    match[1] === "-",
    BigInt(digitText === "" ? "0" : digitText),
    exponent - fraction.length,
  );
}

function digitCount(value: bigint): number {
  return value === 0n ? 1 : value.toString().length;
}

function leadingDigitExponent(value: ExactDecimal): number {
  return digitCount(value.digits) - 1 + value.exponent;
}

function decimalPlacesOfExact(value: ExactDecimal): number {
  return Math.max(0, -value.exponent);
}

function absolute(value: ExactDecimal): ExactDecimal {
  return { ...value, negative: false };
}

function isZero(value: ExactDecimal): boolean {
  return value.digits === 0n;
}

function roundHalfAwayFromZero(
  value: ExactDecimal,
  exponent: number,
): ExactDecimal {
  if (value.exponent >= exponent) return value;
  const divisor = 10n ** BigInt(exponent - value.exponent);
  const quotient = value.digits / divisor;
  const remainder = value.digits % divisor;
  const rounded = remainder * 2n >= divisor ? quotient + 1n : quotient;
  return normalized(value.negative, rounded, exponent);
}

function truncateTowardZero(value: ExactDecimal): bigint {
  if (value.exponent >= 0) return value.digits * 10n ** BigInt(value.exponent);
  return value.digits / 10n ** BigInt(-value.exponent);
}

function plainDecimalText(
  value: ExactDecimal,
  decimals: number,
): string {
  const rounded = roundHalfAwayFromZero(value, -decimals);
  const scaled = rounded.digits * 10n ** BigInt(rounded.exponent + decimals);
  const text = scaled.toString().padStart(decimals + 1, "0");
  const integer = text.slice(0, text.length - decimals);
  const fraction = text.slice(text.length - decimals);
  const body = decimals > 0 ? `${integer}.${fraction}` : integer;
  return rounded.negative && scaled !== 0n ? `-${body}` : body;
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

function localizeDecimalText(plain: string): string {
  const locale = formatLocale();
  const separator = decimalSeparator(locale);
  const unsigned = plain.startsWith("-") ? plain.slice(1) : plain;
  const localized = unsigned.replace(".", separator);
  return plain.startsWith("-") ? `${minusSign(locale)}${localized}` : localized;
}

export function formatDecimalAtPlaces(
  value: unknown,
  decimals: number,
): string | null {
  const exact = readReportDecimal(value);
  if (exact === null) return null;
  return localizeDecimalText(plainDecimalText(exact, decimals));
}

export function formatDecimalUpToPlaces(
  value: unknown,
  maxDecimals: number,
): string | null {
  const exact = readReportDecimal(value);
  if (exact === null) return null;
  const rounded = roundHalfAwayFromZero(exact, -maxDecimals);
  return localizeDecimalText(
    plainDecimalText(rounded, decimalPlacesOfExact(rounded)),
  );
}

export type DecimalReportGrid = {
  readonly uncertainty: ExactDecimal;
  readonly exponent: number;
  readonly decimals: number;
};

export function decimalReportGrid(
  expandedUncertainty: unknown,
): DecimalReportGrid | null {
  const exact = readReportDecimal(expandedUncertainty);
  if (exact === null || isZero(exact)) return null;
  const magnitude = absolute(exact);
  const digits = REPORTED_UNCERTAINTY_SIGNIFICANT_DIGITS;
  const uncertainty = roundHalfAwayFromZero(
    magnitude,
    leadingDigitExponent(magnitude) - (digits - 1),
  );
  const exponent = leadingDigitExponent(uncertainty) - (digits - 1);
  return { uncertainty, exponent, decimals: Math.max(0, -exponent) };
}

export function formatDecimalExpandedUncertainty(
  expandedUncertainty: unknown,
): string | null {
  const grid = decimalReportGrid(expandedUncertainty);
  return grid
    ? localizeDecimalText(plainDecimalText(grid.uncertainty, grid.decimals))
    : null;
}

function formatDecimalNatural(value: unknown): string | null {
  return formatDecimalUpToPlaces(value, NATURAL_REPORT_DECIMALS);
}

export function formatDecimalOnGrid(
  value: unknown,
  grid: DecimalReportGrid | null,
): string | null {
  const exact = readReportDecimal(value);
  if (exact === null) return null;
  if (!grid) return formatDecimalNatural(value);
  return localizeDecimalText(
    plainDecimalText(
      roundHalfAwayFromZero(exact, grid.exponent),
      grid.decimals,
    ),
  );
}

export type DecimalReportedMeasurement = {
  value: string;
  uncertainty: string | null;
  decimals: number;
};

export function roundMeasurementForReport(
  value: unknown,
  uncertainty: unknown,
): DecimalReportedMeasurement | null {
  const exact = readReportDecimal(value);
  if (exact === null) return null;
  const grid = decimalReportGrid(uncertainty);
  if (!grid) {
    const rounded = roundHalfAwayFromZero(exact, -NATURAL_REPORT_DECIMALS);
    const decimals = decimalPlacesOfExact(rounded);
    return {
      value: localizeDecimalText(plainDecimalText(rounded, decimals)),
      uncertainty: null,
      decimals,
    };
  }
  return {
    value: formatDecimalOnGrid(value, grid) ?? "",
    uncertainty: formatDecimalExpandedUncertainty(uncertainty),
    decimals: grid.decimals,
  };
}

function resolutionDecimalPlacesOf(resolution: unknown): number | null {
  const exact = readReportDecimal(resolution);
  if (exact === null || exact.negative || isZero(exact)) return null;
  const decimals = decimalPlacesOfExact(exact);
  return decimals > MAX_RESOLUTION_DECIMALS ? null : decimals;
}

export function formatDecimalNominalPoint(
  value: unknown,
  options: { resolution?: unknown; grid?: DecimalReportGrid | null } = {},
): string | null {
  if (readReportDecimal(value) === null) return null;
  const decimals = resolutionDecimalPlacesOf(options.resolution);
  if (decimals !== null) return formatDecimalAtPlaces(value, decimals);
  return formatDecimalOnGrid(value, options.grid ?? null);
}

export function formatDecimalCoverageFactor(
  coverageFactor: unknown,
): string | null {
  return formatDecimalAtPlaces(coverageFactor, 2);
}

const INFINITE_DEGREES_OF_FREEDOM_TEXT = /^(?:\+?infinity|infinito|∞)$/i;

export function formatDecimalEffectiveDegreesOfFreedom(
  value: unknown,
): string | null {
  if (
    typeof value === "string" &&
    INFINITE_DEGREES_OF_FREEDOM_TEXT.test(value.trim())
  ) {
    return "∞";
  }
  const exact = readReportDecimal(value);
  if (exact === null || exact.negative || isZero(exact)) return null;
  const whole = truncateTowardZero(exact);
  if (whole >= INFINITE_REPORTED_DEGREES_OF_FREEDOM) return "∞";
  if (
    whole > REPORTED_DEGREES_OF_FREEDOM_CAP ||
    (whole === REPORTED_DEGREES_OF_FREEDOM_CAP && exact.exponent < 0)
  ) {
    return `>${REPORTED_DEGREES_OF_FREEDOM_CAP}`;
  }
  return whole.toString();
}

export function isProbabilityText(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const exact = readReportDecimal(value);
  return (
    exact !== null &&
    !exact.negative &&
    !isZero(exact) &&
    leadingDigitExponent(exact) < 0
  );
}

export function formatDecimalPercent(probability: unknown): string | null {
  const exact = readReportDecimal(probability);
  if (exact === null) return null;
  const percent = normalized(exact.negative, exact.digits, exact.exponent + 2);
  return localizeDecimalText(
    plainDecimalText(percent, decimalPlacesOfExact(percent)),
  );
}

function scaledTo(value: ExactDecimal, exponent: number): bigint {
  const magnitude = value.digits * 10n ** BigInt(value.exponent - exponent);
  return value.negative ? -magnitude : magnitude;
}

export function compareReportDecimals(
  left: ExactDecimal,
  right: ExactDecimal,
): -1 | 0 | 1 {
  const exponent = Math.min(left.exponent, right.exponent);
  const a = scaledTo(left, exponent);
  const b = scaledTo(right, exponent);
  return a < b ? -1 : a > b ? 1 : 0;
}

export function sameDecimal(left: unknown, right: unknown): boolean {
  const a = readReportDecimal(left);
  const b = readReportDecimal(right);
  return (
    a !== null &&
    b !== null &&
    a.negative === b.negative &&
    a.digits === b.digits &&
    a.exponent === b.exponent
  );
}
