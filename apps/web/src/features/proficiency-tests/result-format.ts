import { formatNumber } from '@calibra-facil/shared/format'

import type { PtResultPoint } from './types'

type PtValuePoint = Pick<
  PtResultPoint,
  | 'labValue'
  | 'labUncertainty'
  | 'refValue'
  | 'refUncertainty'
  | 'sigmaPt'
  | 'scoreType'
  | 'unit'
>

const DIGITS = { maxDecimals: 6 }

/** A no-break space: the unit never wraps onto a line of its own. */
const NBSP = '\u00a0'

function withUnit(text: string, point: PtValuePoint, showUnit: boolean) {
  return showUnit && point.unit ? `${text}${NBSP}${point.unit}` : text
}

function valueWithUncertainty(
  value: number,
  uncertainty: number | null | undefined,
) {
  const shown = formatNumber(value, DIGITS)
  return uncertainty == null
    ? shown
    : `${shown} ± ${formatNumber(uncertainty, DIGITS)}`
}

/**
 * The laboratory's result as "value ± U unit". `showUnit` is false where the
 * unit has a column of its own (the table).
 */
export function formatLabResult(point: PtValuePoint, showUnit = true): string {
  return withUnit(
    valueWithUncertainty(point.labValue, point.labUncertainty),
    point,
    showUnit,
  )
}

/**
 * The provider's reference in the same shape as the lab's result: "value ± U
 * unit". A z or z' score is scaled by σ_pt, so there the dispersion shown is
 * σ_pt: "value unit (σ_pt s)".
 */
export function formatReferenceResult(
  point: PtValuePoint,
  showUnit = true,
): string {
  if (point.scoreType === 'z' || point.scoreType === 'z_prime') {
    const value = withUnit(
      formatNumber(point.refValue, DIGITS),
      point,
      showUnit,
    )
    return point.sigmaPt == null
      ? value
      : `${value} (σ_pt ${formatNumber(point.sigmaPt, DIGITS)})`
  }
  return withUnit(
    valueWithUncertainty(point.refValue, point.refUncertainty),
    point,
    showUnit,
  )
}
