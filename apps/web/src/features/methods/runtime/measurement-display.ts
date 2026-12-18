import { formatDecimalInput } from '@calibra-facil/shared/number-input'
import { unitKind } from '@calibra-facil/shared/units'

import { convertDecimal, hasExactConversion } from '@/lib/decimal-units'
import {
  exactDecimalOf,
  plainDecimalText,
  roundToFractionDigits,
} from '@/lib/exact-decimal'

const PLAIN_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/

export function canonicalDecimal(value: unknown): string | null {
  if (typeof value === 'string' && PLAIN_DECIMAL.test(value)) return value
  if (typeof value === 'string' && value.trim() === '') return null
  const exact = exactDecimalOf(value)
  return exact === null ? null : plainDecimalText(exact)
}

type DisplayUnits = {
  columnUnit?: string | null
  displayUnit?: string | null
}

function displayConversionActive({
  columnUnit,
  displayUnit,
}: DisplayUnits): boolean {
  return (
    unitKind(displayUnit) != null &&
    unitKind(columnUnit) === unitKind(displayUnit) &&
    displayUnit !== columnUnit &&
    hasExactConversion(displayUnit) &&
    hasExactConversion(columnUnit)
  )
}

function canonicalToDisplay(canonical: string, units: DisplayUnits): string {
  if (!displayConversionActive(units)) return canonical
  return (
    convertDecimal(
      canonical,
      units.columnUnit,
      units.displayUnit,
      'absolute',
    ) ?? canonical
  )
}

export function displayToColumn(display: string, units: DisplayUnits): string {
  if (!displayConversionActive(units)) return display
  return (
    convertDecimal(display, units.displayUnit, units.columnUnit, 'absolute') ??
    display
  )
}

export function roundedToDecimals(
  text: string,
  maxDecimals: number | null | undefined,
): string {
  if (maxDecimals == null) return text
  const exact = exactDecimalOf(text)
  if (exact === null || exact.exponent >= -maxDecimals) return text
  return plainDecimalText(roundToFractionDigits(exact, maxDecimals))
}

export function shownDecimal(
  canonical: string,
  units: DisplayUnits & { maxDecimals?: number | null },
): string {
  return roundedToDecimals(canonicalToDisplay(canonical, units), units.maxDecimals)
}

export function sameDecimal(left: string | null, right: string | null): boolean {
  if (left === null || right === null) return left === right
  const a = exactDecimalOf(left)
  const b = exactDecimalOf(right)
  if (a === null || b === null) return false
  return plainDecimalText(a) === plainDecimalText(b)
}

export function measurementDisplayText({
  value,
  ...units
}: DisplayUnits & {
  value: unknown
  maxDecimals?: number | null
}): string {
  const canonical = canonicalDecimal(value)
  if (canonical == null) return ''
  return formatDecimalInput(shownDecimal(canonical, units))
}
