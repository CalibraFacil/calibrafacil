import {
  type MeasurementUnit,
  type QuantityKind,
  canonicalUnitFor,
  unitKind,
} from "./registry";
import { convertDecimal, type ConversionMode } from "./convert";
import { canonicalTextOf } from "../decimal";
import { toRecord } from "@calibra-facil/shared/record";

export type SpecificationFieldLike = {
  key: string;
  type: "text" | "number" | "select" | "weighing_ranges";
  unit?: string | null;
};

type MethodTableColumnLike = {
  key: string;
  type: "text" | "number";
  unit?: string | null;
  quantityKind?: string | null;
};

export type MethodInputFieldLike = {
  key: string;
  type: "text" | "number" | "select" | "table";
  unit?: string | null;
  source?: string | null;
  quantityKind?: string | null;
  columns?: MethodTableColumnLike[] | null;
};

export type MethodFormulaLike = {
  outputKey: string;
  unit?: string | null;
};

export type UnitConversionTrace = {
  fieldPath: string;
  originalValue: string;
  originalUnit: string;
  normalizedValue: string;
  normalizedUnit: string;
  reason: string;
};

export function resolveDisplayUnit(
  baseUnit: string | null | undefined,
  literalUnit: string | null | undefined,
): string | undefined {
  const baseKind = unitKind(baseUnit);
  const literalKind = unitKind(literalUnit);
  if (baseUnit && baseKind && literalKind && baseKind === literalKind) {
    return baseUnit;
  }
  return literalUnit ?? undefined;
}

export function dominantKindForAssetType(
  fields: SpecificationFieldLike[] | null | undefined,
): QuantityKind | null {
  const counts = new Map<QuantityKind, number>();
  for (const field of fields ?? []) {
    const kind =
      field.type === "weighing_ranges" ? "mass" : unitKind(field.unit);
    if (kind) {
      counts.set(kind, (counts.get(kind) ?? 0) + 1);
    }
  }

  let best: QuantityKind | null = null;
  let bestCount = 0;
  for (const [kind, count] of counts) {
    if (count > bestCount) {
      best = kind;
      bestCount = count;
    }
  }
  return best;
}

const DELTA_QUANTITY_KINDS: ReadonlySet<string> = new Set([
  "correction",
  "error",
  "deviation",
  "tolerance",
  "uncertainty",
  "resolution",
  "drift",
  "span",
]);

export function conversionModeForQuantityKind(
  quantityKind: string | null | undefined,
): ConversionMode {
  return quantityKind && DELTA_QUANTITY_KINDS.has(quantityKind)
    ? "delta"
    : "absolute";
}

type Converted = { original: string; converted: string };

function convertedValue(
  value: unknown,
  fromUnit: string,
  toUnit: string,
  mode: ConversionMode,
): Converted | null {
  const original = canonicalTextOf(value);
  if (original === null) return null;
  const converted = convertDecimal(original, fromUnit, toUnit, mode);
  return converted === null ? null : { original, converted };
}

function traced(
  fieldPath: string,
  conversion: Converted,
  originalUnit: string,
  normalizedUnit: MeasurementUnit,
  reason: string,
): UnitConversionTrace {
  return {
    fieldPath,
    originalValue: conversion.original,
    originalUnit,
    normalizedValue: conversion.converted,
    normalizedUnit,
    reason,
  };
}

const RANGE_FIELDS: ReadonlyArray<{
  key: "min" | "max" | "resolution";
  mode: ConversionMode;
}> = [
  { key: "min", mode: "absolute" },
  { key: "max", mode: "absolute" },
  { key: "resolution", mode: "delta" },
];

function convertRanges(
  value: unknown,
  fromUnit: string,
  toUnit: string,
  onConverted: (path: string, conversion: Converted) => void,
): unknown {
  if (!Array.isArray(value)) return value;
  return value.map((item, index) => {
    if (!item || typeof item !== "object") return item;
    const range = toRecord(item);
    const nextRange: Record<string, unknown> = {
      ...range,
      rangeUnit: toUnit,
      resolutionUnit: toUnit,
    };
    for (const { key, mode } of RANGE_FIELDS) {
      const conversion = convertedValue(range[key], fromUnit, toUnit, mode);
      if (conversion === null) continue;
      nextRange[key] = conversion.converted;
      onConverted(`[${index}].${key}`, conversion);
    }
    return nextRange;
  });
}

export function normalizeRangeSpecsForStorage(
  value: unknown,
  baseUnit: string | null | undefined,
  fieldPath = "ranges",
): { value: unknown; conversions: UnitConversionTrace[] } {
  const baseKind = unitKind(baseUnit);
  if (!baseUnit || !baseKind || !Array.isArray(value)) {
    return { value, conversions: [] };
  }
  const canonical = canonicalUnitFor(baseKind);
  const conversions: UnitConversionTrace[] = [];
  const next = convertRanges(value, baseUnit, canonical, (path, conversion) =>
    conversions.push(
      traced(
        `${fieldPath}${path}`,
        conversion,
        baseUnit,
        canonical,
        "asset_specification",
      ),
    ),
  );
  return { value: next, conversions };
}

export function normalizeRangeSpecsForDisplay(
  value: unknown,
  baseUnit: string | null | undefined,
): unknown {
  const baseKind = unitKind(baseUnit);
  if (!baseUnit || !baseKind || !Array.isArray(value)) return value;
  return convertRanges(value, canonicalUnitFor(baseKind), baseUnit, () => {});
}

export function normalizeSpecificationsForStorage(
  specifications: Record<string, unknown> | null | undefined,
  definition: SpecificationFieldLike[] | null | undefined,
  baseUnit: string | null | undefined,
): {
  specifications: Record<string, unknown> | null | undefined;
  conversions: UnitConversionTrace[];
} {
  const baseKind = unitKind(baseUnit);
  if (!specifications || !definition?.length || !baseUnit || !baseKind) {
    return { specifications, conversions: [] };
  }
  const canonical = canonicalUnitFor(baseKind);
  const nextSpecifications: Record<string, unknown> = { ...specifications };
  const conversions: UnitConversionTrace[] = [];
  for (const field of definition) {
    const rawValue = specifications[field.key];
    if (rawValue === undefined) continue;
    if (field.type === "weighing_ranges") {
      const normalized = normalizeRangeSpecsForStorage(
        rawValue,
        baseUnit,
        field.key,
      );
      nextSpecifications[field.key] = normalized.value;
      conversions.push(...normalized.conversions);
      continue;
    }
    if (field.type !== "number" || unitKind(field.unit) !== baseKind) continue;
    const conversion = convertedValue(
      rawValue,
      baseUnit,
      canonical,
      "absolute",
    );
    if (conversion === null) continue;
    nextSpecifications[field.key] = conversion.converted;
    conversions.push(
      traced(field.key, conversion, baseUnit, canonical, "asset_specification"),
    );
  }
  return { specifications: nextSpecifications, conversions };
}

export function denormalizeSpecificationsForDisplay(
  specifications: Record<string, unknown> | null | undefined,
  definition: SpecificationFieldLike[] | null | undefined,
  baseUnit: string | null | undefined,
): Record<string, unknown> | null | undefined {
  const baseKind = unitKind(baseUnit);
  if (!specifications || !definition?.length || !baseUnit || !baseKind) {
    return specifications;
  }
  const canonical = canonicalUnitFor(baseKind);
  const nextSpecifications: Record<string, unknown> = { ...specifications };
  for (const field of definition) {
    const rawValue = specifications[field.key];
    if (rawValue === undefined) continue;
    if (field.type === "weighing_ranges") {
      nextSpecifications[field.key] = normalizeRangeSpecsForDisplay(
        rawValue,
        baseUnit,
      );
      continue;
    }
    if (field.type !== "number" || unitKind(field.unit) !== baseKind) continue;
    const conversion = convertedValue(
      rawValue,
      canonical,
      baseUnit,
      "absolute",
    );
    if (conversion !== null)
      nextSpecifications[field.key] = conversion.converted;
  }
  return nextSpecifications;
}

type Direction = "storage" | "display";

function convertMethodData(
  data: Record<string, unknown>,
  fields: readonly MethodInputFieldLike[],
  baseUnit: string,
  canonical: MeasurementUnit,
  direction: Direction,
  onConverted: (path: string, conversion: Converted) => void,
): Record<string, unknown> {
  const baseKind = unitKind(baseUnit);
  const [from, to] =
    direction === "storage" ? [baseUnit, canonical] : [canonical, baseUnit];
  const next: Record<string, unknown> = { ...data };
  for (const field of fields) {
    if (field.source === "asset_spec") continue;
    const raw = data[field.key];
    if (raw === undefined) continue;
    if (field.type === "number" && unitKind(field.unit) === baseKind) {
      const conversion = convertedValue(
        raw,
        from,
        to,
        conversionModeForQuantityKind(field.quantityKind),
      );
      if (conversion === null) continue;
      next[field.key] = conversion.converted;
      onConverted(field.key, conversion);
      continue;
    }
    if (field.type !== "table" || !Array.isArray(raw) || !field.columns)
      continue;
    const columns = field.columns;
    next[field.key] = raw.map((row, rowIndex) => {
      if (!row || typeof row !== "object") return row;
      const nextRow = toRecord(row);
      for (const column of columns) {
        if (unitKind(column.unit) !== baseKind) continue;
        const conversion = convertedValue(
          nextRow[column.key],
          from,
          to,
          conversionModeForQuantityKind(column.quantityKind),
        );
        if (conversion === null) continue;
        nextRow[column.key] = conversion.converted;
        onConverted(`${field.key}[${rowIndex}].${column.key}`, conversion);
      }
      return nextRow;
    });
  }
  return next;
}

export function normalizeMethodDataForStorage(
  data: Record<string, unknown> | null | undefined,
  fields: readonly MethodInputFieldLike[] | null | undefined,
  baseUnit: string | null | undefined,
): {
  data: Record<string, unknown> | null | undefined;
  conversions: UnitConversionTrace[];
} {
  const baseKind = unitKind(baseUnit);
  if (!data || !fields?.length || !baseUnit || !baseKind) {
    return { data, conversions: [] };
  }
  const canonical = canonicalUnitFor(baseKind);
  const conversions: UnitConversionTrace[] = [];
  const next = convertMethodData(
    data,
    fields,
    baseUnit,
    canonical,
    "storage",
    (path, conversion) =>
      conversions.push(
        traced(path, conversion, baseUnit, canonical, "job_input"),
      ),
  );
  return { data: next, conversions };
}

export function denormalizeMethodDataForDisplay(
  data: Record<string, unknown> | null | undefined,
  fields: readonly MethodInputFieldLike[] | null | undefined,
  baseUnit: string | null | undefined,
): Record<string, unknown> | null | undefined {
  const baseKind = unitKind(baseUnit);
  if (!data || !fields?.length || !baseUnit || !baseKind) return data;
  return convertMethodData(
    data,
    fields,
    baseUnit,
    canonicalUnitFor(baseKind),
    "display",
    () => {},
  );
}

export function denormalizeMethodResultsForDisplay(
  results: Record<string, unknown> | null | undefined,
  formulas: readonly MethodFormulaLike[] | null | undefined,
  baseUnit: string | null | undefined,
): Record<string, unknown> | null | undefined {
  const baseKind = unitKind(baseUnit);
  if (!results || !formulas?.length || !baseUnit || !baseKind) return results;
  const canonical = canonicalUnitFor(baseKind);
  const units = new Map(
    formulas.map((formula) => [formula.outputKey, formula]),
  );
  const display = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(display)
      : (convertDecimal(value, canonical, baseUnit, "absolute") ?? value);
  const next: Record<string, unknown> = { ...results };
  for (const [key, value] of Object.entries(results)) {
    const formula = units.get(key);
    if (!formula || unitKind(formula.unit) !== baseKind) continue;
    next[key] = display(value);
  }
  return next;
}
