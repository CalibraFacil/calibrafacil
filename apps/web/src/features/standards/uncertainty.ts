import { t } from '@lingui/core/macro'

import { formatNumber } from '@calibra-facil/shared/format'

export type UncertaintyEntry = {
  uncertainty?: number | null
  unit?: string | null
  coverageFactor?: number | null
}

export function formatCertifiedNumber(
  value: number | null | undefined,
  empty = '—',
): string {
  return formatNumber(value, { maxDecimals: 12, grouping: false, empty })
}

export type UncertaintyRange =
  | { kind: 'none' }
  | { kind: 'mixed-units' }
  | { kind: 'range'; min: number; max: number; unit: string }

export function certifiedUncertaintyRange(
  entries: ReadonlyArray<UncertaintyEntry>,
): UncertaintyRange {
  const withValue = entries.flatMap((entry) =>
    entry.uncertainty == null
      ? []
      : [{ uncertainty: entry.uncertainty, unit: entry.unit ?? '' }],
  )
  const first = withValue[0]
  if (!first) return { kind: 'none' }
  if (withValue.some((entry) => entry.unit !== first.unit)) {
    return { kind: 'mixed-units' }
  }
  const values = withValue.map((entry) => entry.uncertainty)
  return {
    kind: 'range',
    min: Math.min(...values),
    max: Math.max(...values),
    unit: first.unit,
  }
}

export function formatUncertaintyRange(
  range: Extract<UncertaintyRange, { kind: 'range' }>,
): string {
  const unit = range.unit ? ` ${range.unit}` : ''
  const min = formatCertifiedNumber(range.min)
  const max = formatCertifiedNumber(range.max)
  if (range.min === range.max) return `±${max}${unit}`
  return `±${min} – ±${max}${unit}`
}

export type CoverageFactorSummary =
  | { kind: 'none' }
  | { kind: 'single'; k: number }
  | { kind: 'varies'; min: number; max: number }

export function certifiedCoverageFactor(
  entries: ReadonlyArray<UncertaintyEntry>,
): CoverageFactorSummary {
  const factors = entries.flatMap((entry) =>
    entry.coverageFactor == null ? [] : [entry.coverageFactor],
  )
  if (factors.length === 0) return { kind: 'none' }
  const min = Math.min(...factors)
  const max = Math.max(...factors)
  return min === max ? { kind: 'single', k: min } : { kind: 'varies', min, max }
}

export function formatCoverageFactor(summary: CoverageFactorSummary): string {
  if (summary.kind === 'none') return ''
  if (summary.kind === 'single') {
    return `k = ${formatCertifiedNumber(summary.k)}`
  }
  const min = formatCertifiedNumber(summary.min)
  const max = formatCertifiedNumber(summary.max)
  return t`k = ${min} a ${max}`
}
