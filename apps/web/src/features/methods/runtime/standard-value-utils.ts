import { convertDecimal, unitKind } from '@calibra-facil/shared/units'

import type { MethodTableColumn } from './types'

export interface StandardCertifiedValueOption {
  standardId: number
  standardName: string
  certificateNumber: string
  certifiedValueIndex: number
  nominal: string
  value: string
  uncertainty: string
  coverageFactor: number
  drift: string | null
  unit: string
  optionLabel: string
}

function toColumnUnit(
  rawValue: string,
  optionUnit: string | undefined,
  targetColumn: MethodTableColumn | undefined,
): string {
  const columnUnit = targetColumn?.unit
  const kind = unitKind(columnUnit)
  if (
    kind == null ||
    unitKind(optionUnit) !== kind ||
    optionUnit === columnUnit
  ) {
    return rawValue
  }
  return convertDecimal(rawValue, optionUnit, columnUnit) ?? rawValue
}

export function applyStandardValueOption({
  row,
  columnKey,
  columns,
  option,
}: {
  row: Record<string, unknown>
  columnKey: string
  columns: MethodTableColumn[]
  option: StandardCertifiedValueOption
}): Record<string, unknown> {
  const column = columns.find((candidate) => candidate.key === columnKey)
  const targetColumns = column?.standardValue?.targetColumns ?? {}
  const nextRow: Record<string, unknown> = { ...row }

  const assign = (
    targetKey: string | undefined,
    rawValue: string | number | null,
    convert: boolean,
  ) => {
    if (!targetKey || rawValue == null) return
    const targetColumn = columns.find(
      (candidate) => candidate.key === targetKey,
    )
    nextRow[targetKey] = convert
      ? toColumnUnit(String(rawValue), option.unit, targetColumn)
      : String(rawValue)
  }

  assign(targetColumns.value ?? columnKey, option.value, true)
  assign(targetColumns.expandedUncertainty, option.uncertainty, true)
  assign(targetColumns.coverageFactor, option.coverageFactor, false)
  assign(targetColumns.drift, option.drift, true)

  return nextRow
}
