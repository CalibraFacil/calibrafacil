import { t } from '@lingui/core/macro'

import { formatNumber } from '@calibra-facil/shared/format'

/** One certified uncertainty: a value, or a channel / calibrated point. */
export type UncertaintyEntry = {
  uncertainty?: number | null
  unit?: string | null
  coverageFactor?: number | null
}

/**
 * A certified number in pt-BR ("0,000002", "2,58"): decimal comma, no
 * grouping, and never an exponent — a sub-microgram U must stay readable
 * ("0,000002", not "2e-6"). Float noise past 12 decimals is cut.
 */
export function formatCertifiedNumber(
  value: number | null | undefined,
  empty = '—',
): string {
  return formatNumber(value, { maxDecimals: 12, grouping: false, empty })
}

export type UncertaintyRange =
  | { kind: 'none' }
  /** The entries do not share a unit, so a single range would mislead. */
  | { kind: 'mixed-units' }
  | { kind: 'range'; min: number; max: number; unit: string }

/**
 * The span of expanded uncertainties (U) a multi-value standard certifies, for
 * the summary tile: "±0,002 – ±0,5 mg". It never reads the coverage factor as
 * an uncertainty: k is not a U, and it belongs in the tile's hint (see
 * `certifiedCoverageFactor`).
 */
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

/** "±0,5 mg" for one value, "±0,002 – ±0,5 mg" for a span (pt-BR numbers). */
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

/**
 * The coverage factor (k) the certified values carry themselves. A value or
 * point with its own k wins over the standard-level one, so the tile says "k = 2"
 * when they agree and "k = 2 a 2,45" when they do not.
 */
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

/** "k = 2" or "k = 2 a 2,45". */
export function formatCoverageFactor(summary: CoverageFactorSummary): string {
  if (summary.kind === 'none') return ''
  if (summary.kind === 'single') {
    return `k = ${formatCertifiedNumber(summary.k)}`
  }
  const min = formatCertifiedNumber(summary.min)
  const max = formatCertifiedNumber(summary.max)
  return t`k = ${min} a ${max}`
}
