import { parseMeasurementInput } from '@calibra-facil/shared/calibration-format'
import { formatNumberInput } from '@calibra-facil/shared/number-input'
import { convertUnitValue, unitKind } from '@calibra-facil/shared/units'

/**
 * How a stored reading shows in a number cell. Shared by the cells
 * (`measurement-number-cell.tsx`, `standard-value-cell.tsx`) and by the grid,
 * which sizes its columns to the longest value it shows (`entry-grid-fit.ts`).
 * Display only: nothing here changes what is stored.
 */

/**
 * A stored cell value as a number in the column's canonical unit. Stored text
 * ("1,5" saved by a pt-BR session, "1.5") reads the same in every UI language:
 * it is not what the person is typing now.
 */
export function parseCanonical(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '') {
    return parseMeasurementInput(value)
  }
  return null
}

type DisplayUnits = {
  /** The column's canonical/storage unit (e.g. "g"). */
  columnUnit?: string | null
  /** The asset's display unit for entry/view (e.g. "kg"). */
  displayUnit?: string | null
}

/** Whether the cell converts between the storage and the display unit. */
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

/** A canonical value in the display unit (unconverted when it cannot be). */
function canonicalToDisplay(canonical: number, units: DisplayUnits): number {
  if (!displayConversionActive(units)) return canonical
  return (
    convertUnitValue(canonical, units.columnUnit, units.displayUnit) ??
    canonical
  )
}

/**
 * The number the cell shows for a canonical value, before the decimal separator:
 * rounded to `maxDecimals` (the resolution), else to 12 significant digits.
 */
export function shownNumber(
  canonical: number,
  units: DisplayUnits & { maxDecimals?: number | null },
): number {
  const display = canonicalToDisplay(canonical, units)
  return units.maxDecimals != null
    ? Number(display.toFixed(units.maxDecimals))
    : Number(display.toPrecision(12))
}

/**
 * The text a number cell shows for a stored value ('' when empty), with the UI
 * language's decimal separator and no grouping, so it reads back as typed.
 */
export function measurementDisplayText({
  value,
  ...units
}: DisplayUnits & {
  value: unknown
  /** Max fractional digits in the display unit (from the resolution). */
  maxDecimals?: number | null
}): string {
  const canonical = parseCanonical(value)
  if (canonical == null) return ''
  return formatNumberInput(shownNumber(canonical, units))
}
