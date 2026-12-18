import { useCallback } from 'react'
import {
  canonicalUnitFor,
  convertUnitValue,
  unitKind,
} from '@calibra-facil/shared/units'
import { exactDisplayUnit } from '@/lib/decimal-units'
import { type JobData } from '@/features/jobs/execution'

export type AssetBaseMeasurementUnit =
  | NonNullable<JobData['assetSnapshot']>['baseMeasurementUnit']
  | null

export function useAssetUnitConversion(
  assetBaseMeasurementUnit: AssetBaseMeasurementUnit,
) {
  const displayUnitFor = useCallback(
    (unit?: string | null) =>
      exactDisplayUnit(assetBaseMeasurementUnit, unit) ?? unit ?? undefined,
    [assetBaseMeasurementUnit],
  )
  const convertValueToDisplayUnit = useCallback(
    (value: number, unit?: string | null) => {
      const kind = unitKind(assetBaseMeasurementUnit)
      if (kind == null || unitKind(unit) !== kind) {
        return value
      }

      return convertUnitValue(value, unit, assetBaseMeasurementUnit) ?? value
    },
    [assetBaseMeasurementUnit],
  )
  const convertCanonicalValueToDisplayUnit = useCallback(
    (value: unknown, unit?: string | null) => {
      const kind = unitKind(assetBaseMeasurementUnit)
      if (
        typeof value !== 'number' ||
        kind == null ||
        unitKind(unit) !== kind
      ) {
        return value
      }

      return (
        convertUnitValue(
          value,
          canonicalUnitFor(kind),
          assetBaseMeasurementUnit,
        ) ?? value
      )
    },
    [assetBaseMeasurementUnit],
  )

  return {
    displayUnitFor,
    convertValueToDisplayUnit,
    convertCanonicalValueToDisplayUnit,
  }
}
