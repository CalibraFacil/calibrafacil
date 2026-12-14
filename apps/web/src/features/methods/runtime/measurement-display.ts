import { parseMeasurementInput } from '@calibra-facil/shared/calibration-format'
import { formatNumberInput } from '@calibra-facil/shared/number-input'
import { convertUnitValue, unitKind } from '@calibra-facil/shared/units'

export function parseCanonical(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    return parseMeasurementInput(value)
  }
  return null
}

type DisplayUnits = {
  columnUnit?: string | null
  displayUnit?: string | null
}

export function displayConversionActive({
  columnUnit,
  displayUnit,
}: DisplayUnits): boolean {
  return (
    unitKind(displayUnit) != null &&
    unitKind(columnUnit) === unitKind(displayUnit) &&
    displayUnit !== columnUnit
  )
}

function canonicalToDisplay(canonical: number, units: DisplayUnits): number {
  if (!displayConversionActive(units)) return canonical
  return (
    convertUnitValue(canonical, units.columnUnit, units.displayUnit) ??
    canonical
  )
}

export function shownNumber(
  canonical: number,
  units: DisplayUnits & { maxDecimals?: number | null },
): number {
  const display = canonicalToDisplay(canonical, units)
  return units.maxDecimals != null
    ? Number(display.toFixed(units.maxDecimals))
    : Number(display.toPrecision(12))
}

export function measurementDisplayText({
  value,
  ...units
}: DisplayUnits & {
  value: unknown
  maxDecimals?: number | null
}): string {
  const canonical = parseCanonical(value)
  if (canonical == null) return ''
  return formatNumberInput(shownNumber(canonical, units))
}
