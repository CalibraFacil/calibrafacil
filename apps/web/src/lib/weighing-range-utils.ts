import { t } from '@lingui/core/macro'

import {
  canonicalTextOf,
  compareDecimals,
  formatUpToDecimalPlaces,
  toExactDecimal,
  type ExactDecimal,
} from '@calibra-facil/shared/decimal'
import {
  convertExact,
  decimalsForResolution,
  unitKind,
} from '@calibra-facil/shared/units'

export { decimalsForResolution }

type RangeNumber = number | string

export type WeighingRangeSpec = {
  label?: string
  min?: RangeNumber | null
  max?: RangeNumber | null
  rangeUnit?: string
  resolution?: RangeNumber | null
  resolutionUnit?: string
}

export type ResolvedWeighingRange = {
  label: string
  min: string | null
  max: string | null
  rangeUnit: string
  resolution: string
  resolutionUnit: string
}

export type WeighingRangeResolverTargetColumns = {
  rangeLabel?: string
  rangeMin?: string
  rangeMax?: string
  rangeUnit?: string
  resolution?: string
  resolutionUnit?: string
}

function sameKind(a: unknown, b: unknown): boolean {
  const kindA = unitKind(a)
  return kindA != null && kindA === unitKind(b)
}

export function isWeighingRangeSpecArray(
  value: unknown,
): value is WeighingRangeSpec[] {
  return (
    Array.isArray(value) &&
    value.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        ('min' in item || 'max' in item || 'resolution' in item),
    )
  )
}

function boundIn(
  value: RangeNumber | null | undefined,
  rangeUnit: string | undefined,
  pointUnit: string | undefined,
): ExactDecimal | null | undefined {
  if (value == null) return undefined
  const exact = toExactDecimal(value)
  return exact === null
    ? null
    : convertExact(exact, rangeUnit, pointUnit, 'absolute')
}

function hasRangeBoundaryMatch(
  pointValue: ExactDecimal,
  range: WeighingRangeSpec,
  pointUnit: string | undefined,
): boolean {
  if (!sameKind(range.rangeUnit, pointUnit)) return false

  const min = boundIn(range.min, range.rangeUnit, pointUnit)
  const max = boundIn(range.max, range.rangeUnit, pointUnit)

  if (min === null || max === null) return false
  if (min !== undefined && compareDecimals(pointValue, min) < 0) return false
  if (max !== undefined && compareDecimals(pointValue, max) > 0) return false

  return true
}

export function resolveWeighingRange(
  pointValue: unknown,
  pointUnit: string | undefined,
  ranges: unknown,
): ResolvedWeighingRange | null {
  const exactPointValue = toExactDecimal(pointValue)
  if (exactPointValue == null || unitKind(pointUnit) == null) return null
  if (!isWeighingRangeSpecArray(ranges)) return null

  for (const range of ranges) {
    const resolution = canonicalTextOf(range.resolution)
    if (
      !sameKind(range.rangeUnit, pointUnit) ||
      !sameKind(range.resolutionUnit, pointUnit) ||
      resolution === null
    ) {
      continue
    }

    if (!hasRangeBoundaryMatch(exactPointValue, range, pointUnit)) {
      continue
    }

    return {
      label: range.label?.trim() || buildFallbackRangeLabel(range),
      min: canonicalTextOf(range.min),
      max: canonicalTextOf(range.max),
      rangeUnit: range.rangeUnit ?? '',
      resolution,
      resolutionUnit: range.resolutionUnit ?? '',
    }
  }

  return null
}

function buildFallbackRangeLabel(range: WeighingRangeSpec): string {
  const unit = unitKind(range.rangeUnit) != null ? range.rangeUnit : ''
  const min = range.min == null ? '0' : String(range.min)
  const max = range.max == null ? 'acima' : String(range.max)
  const bounds = `${min} a ${max}`
  return unit ? `${bounds} ${unit}` : bounds
}

function rangeNumber(value: RangeNumber): string {
  return formatUpToDecimalPlaces(value, 20) ?? String(value)
}

export function formatWeighingRangeSpec(range: WeighingRangeSpec): string {
  const label = range.label?.trim() || buildFallbackRangeLabel(range)
  const rangeUnit = unitKind(range.rangeUnit) != null ? range.rangeUnit : ''
  const resolutionUnit =
    unitKind(range.resolutionUnit) != null ? range.resolutionUnit : ''
  const min = range.min == null ? '0' : rangeNumber(range.min)
  const max = range.max == null ? t`acima` : rangeNumber(range.max)
  const resolutionText =
    range.resolution == null ? '' : rangeNumber(range.resolution)
  const resolutionValue = `${resolutionText}${resolutionUnit ? ` ${resolutionUnit}` : ''}`
  const resolution =
    range.resolution == null
      ? t`resolução não informada`
      : t`resolução ${resolutionValue}`
  const rangeBounds = t`${min} a ${max}`
  const bounds = rangeUnit ? `${rangeBounds} ${rangeUnit}` : rangeBounds

  return t`${label}: ${bounds}, ${resolution}`
}
