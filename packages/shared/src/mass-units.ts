import { foldText } from "./text";
import {
  normalizedDecimal,
  plainDecimalText,
  shiftDecimal,
  toExactDecimal,
} from "./decimal";
import {
  type SpecificationFieldLike,
  convertDecimal,
  resolveDisplayUnit,
} from "./units";

export type MassUnit = "mg" | "g" | "kg";

const CANONICAL_MASS_UNIT = "g" as const;

export type AssetSpecificationFieldLike = SpecificationFieldLike;

export function isMassUnit(unit: unknown): unit is MassUnit {
  return unit === "mg" || unit === "g" || unit === "kg";
}

export function normalizeMassUnit(unit: unknown): MassUnit | null {
  if (typeof unit !== "string") {
    return null;
  }

  const normalized = unit.trim().toLowerCase();
  return isMassUnit(normalized) ? normalized : null;
}

export function convertMassValue(
  value: unknown,
  fromUnit: unknown,
  toUnit: unknown,
): string | null {
  const normalizedFrom = normalizeMassUnit(fromUnit);
  const normalizedTo = normalizeMassUnit(toUnit);

  if (!normalizedFrom || !normalizedTo) {
    return null;
  }

  return convertDecimal(value, normalizedFrom, normalizedTo, "absolute");
}

export function isMassMeasurementUnit(unit: unknown): unit is MassUnit {
  return isMassUnit(unit);
}

export function resolveMassDisplayUnit(
  baseMeasurementUnit: MassUnit | null | undefined,
  literalUnit: string | null | undefined,
): string | undefined {
  return resolveDisplayUnit(baseMeasurementUnit, literalUnit);
}

function isMassSpecificationField(
  field: AssetSpecificationFieldLike | null | undefined,
): boolean {
  if (!field) return false;
  return field.type === "weighing_ranges" || isMassMeasurementUnit(field.unit);
}

export function isMassAssetTypeDefinition(
  definition: AssetSpecificationFieldLike[] | null | undefined,
  assetType?: { slug?: string | null; name?: string | null },
): boolean {
  const fields = definition ?? [];
  if (fields.some((field) => isMassSpecificationField(field))) {
    return true;
  }

  return isWeighingScaleAssetType(assetType);
}

const WEIGHING_SCALE_KEYWORDS = ["balanca", "balance", "scale"];

export function isWeighingScaleAssetType(assetType?: {
  slug?: string | null;
  name?: string | null;
}): boolean {
  const text = `${foldText(assetType?.slug ?? "")} ${foldText(assetType?.name ?? "")}`;
  return WEIGHING_SCALE_KEYWORDS.some((keyword) => text.includes(keyword));
}

type StandardQuantity = number | string;

type NormalizableCertifiedValue = {
  value: StandardQuantity;
  uncertainty: StandardQuantity;
  unit: string;
  maxError?: StandardQuantity | null;
  drift?: StandardQuantity | null;
  buoyancy?: StandardQuantity | null;
};

export type NormalizableStandardSnapshot = {
  uncertainty: StandardQuantity | null;
  uncertaintyUnit: string | null;
  drift: StandardQuantity | null;
  certifiedValues: readonly NormalizableCertifiedValue[] | null;
};

const MASS_UNIT_POWER_OF_TEN_IN_GRAMS: Record<MassUnit, number> = {
  mg: -3,
  g: 0,
  kg: 3,
};

export function shiftDecimalText(
  value: StandardQuantity,
  powerOfTen: number,
): string | null {
  const exact = toExactDecimal(value);
  return exact === null
    ? null
    : plainDecimalText(normalizedDecimal(shiftDecimal(exact, powerOfTen)));
}

function toGrams(
  value: StandardQuantity | null | undefined,
  unit: unknown,
): StandardQuantity | null | undefined {
  if (value === null || value === undefined) return value;
  const from = normalizeMassUnit(unit);
  if (!from) return value;
  return (
    shiftDecimalText(value, MASS_UNIT_POWER_OF_TEN_IN_GRAMS[from]) ?? value
  );
}

export type NormalizedStandardSnapshot<T extends NormalizableStandardSnapshot> =
  Omit<T, "uncertainty" | "uncertaintyUnit" | "drift" | "certifiedValues"> & {
    uncertainty: StandardQuantity | null;
    uncertaintyUnit: string | null;
    drift: StandardQuantity | null;
    certifiedValues: NormalizableCertifiedValue[] | null;
  };

export function normalizeStandardsForOfficialExecution<
  T extends NormalizableStandardSnapshot,
>(
  standards: readonly T[] | null | undefined,
): NormalizedStandardSnapshot<T>[] | null | undefined {
  if (!standards) {
    return standards;
  }

  return standards.map((standard) => {
    const certifiedValues = standard.certifiedValues?.map(
      (certifiedValue): NormalizableCertifiedValue => {
        const unit = certifiedValue.unit;
        const isMass = normalizeMassUnit(unit) !== null;
        return {
          ...certifiedValue,
          value: toGrams(certifiedValue.value, unit) ?? certifiedValue.value,
          uncertainty:
            toGrams(certifiedValue.uncertainty, unit) ??
            certifiedValue.uncertainty,
          unit: isMass ? CANONICAL_MASS_UNIT : unit,
          maxError: toGrams(certifiedValue.maxError, unit),
          drift: toGrams(certifiedValue.drift, unit),
          buoyancy: toGrams(certifiedValue.buoyancy, unit),
        };
      },
    );

    const driftUnit =
      standard.certifiedValues?.[0]?.unit ?? standard.uncertaintyUnit;
    const uncertaintyIsMass =
      standard.uncertainty !== null &&
      normalizeMassUnit(standard.uncertaintyUnit) !== null;

    return {
      ...standard,
      uncertainty:
        toGrams(standard.uncertainty, standard.uncertaintyUnit) ?? null,
      uncertaintyUnit: uncertaintyIsMass
        ? CANONICAL_MASS_UNIT
        : standard.uncertaintyUnit,
      drift: toGrams(standard.drift, driftUnit) ?? null,
      certifiedValues: certifiedValues ?? null,
    };
  });
}
