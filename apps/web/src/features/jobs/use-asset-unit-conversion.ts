import { useCallback } from 'react'
import {
  canonicalUnitFor,
  convertDecimal,
  resolveDisplayUnit,
  unitKind,
} from '@calibra-facil/shared/units'
import { type JobData } from '@/features/jobs/execution'

export type AssetBaseMeasurementUnit =
  | NonNullable<JobData['assetSnapshot']>['baseMeasurementUnit']
  | null

export function useAssetUnitConversion(
  assetBaseMeasurementUnit: AssetBaseMeasurementUnit,
) {
  const displayUnitFor = useCallback(
    (unit?: string | null) =>
      resolveDisplayUnit(assetBaseMeasurementUnit, unit) ?? unit ?? undefined,
    [assetBaseMeasurementUnit],
  )
  const convertValueToDisplayUnit = useCallback(
    (value: number | string, unit?: string | null): string => {
      const kind = unitKind(assetBaseMeasurementUnit)
      if (kind == null || unitKind(unit) !== kind) {
        return String(value)
      }

      return (
        convertDecimal(value, unit, assetBaseMeasurementUnit) ?? String(value)
      )
    },
    [assetBaseMeasurementUnit],
  )
  const convertCanonicalValueToDisplayUnit = useCallback(
    (value: unknown, unit?: string | null) => {
      const kind = unitKind(assetBaseMeasurementUnit)
      if (kind == null || unitKind(unit) !== kind) {
        return value
      }

      return (
        convertDecimal(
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
