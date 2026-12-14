import { convertUnitValue, unitKind } from '@calibra-facil/shared/units'

import type { MethodTableColumn } from './types'

export interface StandardCertifiedValueOption {
  standardId: number
  standardName: string
  certificateNumber: string
  certifiedValueIndex: number
  nominal: string
  value: number
  uncertainty: number
  coverageFactor: number
  drift: number | null
  unit: string
  optionLabel: string
}

function toColumnUnit(
  rawValue: number,
  optionUnit: string | undefined,
  targetColumn: MethodTableColumn | undefined,
): number {
  const columnUnit = targetColumn?.unit
  const kind = unitKind(columnUnit)
  if (
    kind == null ||
    unitKind(optionUnit) !== kind ||
    optionUnit === columnUnit
  ) {
    return rawValue
  }
  const converted = convertUnitValue(rawValue, optionUnit, columnUnit)
  return converted == null ? rawValue : Number(converted.toPrecision(12))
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
    rawValue: number | null,
    convert: boolean,
  ) => {
    if (!targetKey || rawValue == null) return
    const targetColumn = columns.find(
      (candidate) => candidate.key === targetKey,
    )
    nextRow[targetKey] = convert
      ? toColumnUnit(rawValue, option.unit, targetColumn)
      : rawValue
  }

  assign(targetColumns.value ?? columnKey, option.value, true)
  assign(targetColumns.expandedUncertainty, option.uncertainty, true)
  assign(targetColumns.coverageFactor, option.coverageFactor, false)
  assign(targetColumns.drift, option.drift, true)

  return nextRow
}
