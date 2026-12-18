import { parseMeasurementInput } from "../calibration-format";
import {
  ENGINE_WORKING_PRECISION,
  addRationals,
  decimalOfRational,
  divideRationals,
  fractionDigitsOf,
  multiplyRationals,
  negateRational,
  normalizedDecimal,
  parseRational,
  plainDecimalText,
  rationalOfDecimal,
  roundToSignificantDigits,
  toExactDecimal,
  type ExactDecimal,
  type ExactRational,
} from "../decimal";
import {
  UNIT_REGISTRY,
  normalizeUnitToken,
  type MeasurementUnit,
} from "./registry";

export type ConversionMode = "absolute" | "delta";

type ExactUnit = { factor: ExactRational; offset: ExactRational };

const ZERO: ExactRational = { numerator: 0n, denominator: 1n };

const exactUnits = new Map<MeasurementUnit, ExactUnit>();

function exactUnit(unit: MeasurementUnit): ExactUnit {
  const known = exactUnits.get(unit);
  if (known) return known;
  const definition: { factor: string; offset?: string } =
    UNIT_REGISTRY[unit].toCanonical;
  const factor = parseRational(definition.factor);
  const offset =
    definition.offset === undefined ? ZERO : parseRational(definition.offset);
  if (factor === null || offset === null) {
    throw new RangeError(`unit ${unit} has no exact factor`);
  }
  const exact = { factor, offset };
  exactUnits.set(unit, exact);
  return exact;
}

export function conversionRational(
  value: ExactRational,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): ExactRational | null {
  const from = normalizeUnitToken(fromUnit);
  const to = normalizeUnitToken(toUnit);
  if (!from || !to) return null;
  if (UNIT_REGISTRY[from].kind !== UNIT_REGISTRY[to].kind) return null;
  const source = exactUnit(from);
  const target = exactUnit(to);
  const scaled = multiplyRationals(value, source.factor);
  if (mode === "delta") return divideRationals(scaled, target.factor);
  const canonical = addRationals(scaled, source.offset);
  return divideRationals(
    addRationals(canonical, negateRational(target.offset)),
    target.factor,
  );
}

export function convertExact(
  value: ExactDecimal,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): ExactDecimal | null {
  const converted = conversionRational(
    rationalOfDecimal(value),
    fromUnit,
    toUnit,
    mode,
  );
  return converted === null
    ? null
    : decimalOfRational(converted, ENGINE_WORKING_PRECISION);
}

export function convertDecimal(
  value: unknown,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode = "absolute",
): string | null {
  const exact = toExactDecimal(value);
  if (exact === null) return null;
  const converted = convertExact(exact, fromUnit, toUnit, mode);
  return converted === null
    ? null
    : plainDecimalText(normalizedDecimal(converted));
}

export function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return parseMeasurementInput(value);
  return null;
}

const RESOLUTION_SIGNIFICANT_DIGITS = 12;

export function decimalsForResolution(
  resolution: unknown,
  resolutionUnit?: string | null,
  displayUnit?: string | null,
): number | null {
  const exact = toExactDecimal(resolution);
  if (exact === null || exact.negative || exact.coefficient === 0n) return null;
  const converted =
    resolutionUnit && displayUnit
      ? convertExact(exact, resolutionUnit, displayUnit, "delta")
      : null;
  const value =
    converted !== null && converted.coefficient !== 0n ? converted : exact;
  return fractionDigitsOf(
    roundToSignificantDigits(value, RESOLUTION_SIGNIFICANT_DIGITS, "half-even"),
  );
}
