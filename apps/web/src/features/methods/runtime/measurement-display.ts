import {
  DISPLAY_ROUNDING,
  formatDecimalInput,
  normalizedDecimal,
  plainDecimalText,
  roundToFractionDigits,
  sameDecimalValue,
  toExactDecimal,
} from '@calibra-facil/shared/decimal'
import { convertDecimal, unitKind } from '@calibra-facil/shared/units'

const PLAIN_DECIMAL = /^-?(?:0|[1-9]\d*)(?:\.\d+)?$/

export function canonicalDecimal(value: unknown): string | null {
  if (typeof value === 'string' && PLAIN_DECIMAL.test(value)) return value
  if (typeof value === 'string' && value.trim() === '') return null
  const exact = toExactDecimal(value)
  return exact === null ? null : plainDecimalText(normalizedDecimal(exact))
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
    displayUnit !== columnUnit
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
  const exact = toExactDecimal(text)
  if (exact === null || exact.exponent >= -maxDecimals) return text
  return plainDecimalText(
    normalizedDecimal(
      roundToFractionDigits(exact, maxDecimals, DISPLAY_ROUNDING),
    ),
  )
}

export function shownDecimal(
  canonical: string,
  units: DisplayUnits & { maxDecimals?: number | null },
): string {
  return roundedToDecimals(
    canonicalToDisplay(canonical, units),
    units.maxDecimals,
  )
}

export function sameDecimal(
  left: string | null,
  right: string | null,
): boolean {
  if (left === null || right === null) return left === right
  const a = toExactDecimal(left)
  const b = toExactDecimal(right)
  return a !== null && b !== null && sameDecimalValue(a, b)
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
