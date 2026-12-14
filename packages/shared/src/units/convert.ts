import { parseMeasurementInput } from "../calibration-format";
import { UNIT_REGISTRY, normalizeUnitToken } from "./registry";

function offsetOf(unit: keyof typeof UNIT_REGISTRY): number {
  const def = UNIT_REGISTRY[unit];
  return "offset" in def.toCanonical ? def.toCanonical.offset : 0;
}

export function toCanonicalValue(value: number, unit: unknown): number | null {
  const normalized = normalizeUnitToken(unit);
  if (!normalized) return null;
  const def = UNIT_REGISTRY[normalized];
  return value * def.toCanonical.factor + offsetOf(normalized);
}

export function fromCanonicalValue(
  value: number,
  unit: unknown,
): number | null {
  const normalized = normalizeUnitToken(unit);
  if (!normalized) return null;
  const def = UNIT_REGISTRY[normalized];
  return (value - offsetOf(normalized)) / def.toCanonical.factor;
}

export function convertUnitValue(
  value: number,
  fromUnit: unknown,
  toUnit: unknown,
): number | null {
  const from = normalizeUnitToken(fromUnit);
  const to = normalizeUnitToken(toUnit);
  if (!from || !to) return null;
  if (UNIT_REGISTRY[from].kind !== UNIT_REGISTRY[to].kind) return null;

  const canonical = toCanonicalValue(value, from);
  if (canonical == null) return null;
  return fromCanonicalValue(canonical, to);
}

export function convertUnitDelta(
  value: number,
  fromUnit: unknown,
  toUnit: unknown,
): number | null {
  const from = normalizeUnitToken(fromUnit);
  const to = normalizeUnitToken(toUnit);
  if (!from || !to) return null;
  if (UNIT_REGISTRY[from].kind !== UNIT_REGISTRY[to].kind) return null;

  return (
    (value * UNIT_REGISTRY[from].toCanonical.factor) /
    UNIT_REGISTRY[to].toCanonical.factor
  );
}

export function parseNumericValue(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") return parseMeasurementInput(value);
  return null;
}

export function decimalsForResolution(
  resolution: number,
  resolutionUnit?: string | null,
  displayUnit?: string | null,
): number | null {
  if (!Number.isFinite(resolution) || resolution <= 0) return null;

  let value = resolution;
  if (resolutionUnit && displayUnit) {
    const converted = convertUnitDelta(resolution, resolutionUnit, displayUnit);
    if (converted != null && converted > 0) {
      value = converted;
    }
  }

  const normalized = Number(value.toPrecision(12));
  const text = String(normalized);

  const exponentMatch = text.match(/e-(\d+)/i);
  if (exponentMatch?.[1]) {
    return Number.parseInt(exponentMatch[1], 10);
  }

  const fractional = text.split(".")[1];
  return fractional ? fractional.length : 0;
}
