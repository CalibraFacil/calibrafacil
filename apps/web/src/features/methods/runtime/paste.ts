import { t } from '@lingui/core/macro'
import { readNumberInput } from '@calibra-facil/shared/number-input'
import type { MethodTableColumn } from './types'
import { parseClipboardMatrix } from '@/lib/clipboard-table'
import { numberRefusalMessage } from '@/lib/number-input'

export function isNumericString(value: string) {
  return /^-?\d*\.?\d+$/.test(value)
}

function isBulkPasteBlockedColumn(column: MethodTableColumn): boolean {
  return (
    column.role === 'mass_standard_composition' ||
    column.role === 'standard_value'
  )
}

export type ParsePastedReadingsResult =
  | {
      ok: true
      rows: Array<Record<string, unknown>>
      rowCount: number
      columnCount: number
    }
  | { ok: false; error: string }

export function parsePastedReadings({
  text,
  columns,
  startColumnIndex = 0,
}: {
  text: string
  columns: MethodTableColumn[]
  startColumnIndex?: number
}): ParsePastedReadingsResult {
  if (columns.length === 0) {
    return { ok: false, error: t`A tabela não possui colunas definidas.` }
  }

  if (startColumnIndex < 0 || startColumnIndex >= columns.length) {
    return { ok: false, error: t`Coluna de destino inválida para a colagem.` }
  }

  const clipboard = parseClipboardMatrix(text)
  if (!clipboard.ok) {
    return { ok: false, error: clipboard.error }
  }
  const { rows: matrix, width } = clipboard

  if (startColumnIndex + width > columns.length) {
    return {
      ok: false,
      error: t`O conteúdo colado tem mais colunas do que a tabela comporta a partir desta coluna.`,
    }
  }

  const targetColumns = columns.slice(
    startColumnIndex,
    startColumnIndex + width,
  )

  return readMatrix(matrix, width, targetColumns)
}

function readMatrix(
  matrix: string[][],
  width: number,
  targetColumns: MethodTableColumn[],
): ParsePastedReadingsResult {
  const blockedColumn = targetColumns.find(isBulkPasteBlockedColumn)
  if (blockedColumn) {
    const columnLabel = blockedColumn.label
    return {
      ok: false,
      error: t`Não é possível colar valores na coluna "${columnLabel}" (preenchida automaticamente).`,
    }
  }

  const rows: Array<Record<string, unknown>> = []
  for (const cells of matrix) {
    const row: Record<string, unknown> = {}
    for (let columnOffset = 0; columnOffset < width; columnOffset++) {
      const column = targetColumns[columnOffset]
      const rawCell = cells[columnOffset] ?? ''
      const trimmed = rawCell.trim()

      if (column.type === 'number') {
        if (trimmed === '') {
          row[column.key] = null
          continue
        }
        const parsed = readNumberInput(trimmed)
        if (!parsed.ok) {
          const columnLabel = column.label
          const refusal = numberRefusalMessage(trimmed, parsed)
          return {
            ok: false,
            error: refusal
              ? t`Valor não lido na coluna "${columnLabel}": ${refusal}.`
              : t`Valor não numérico na coluna "${columnLabel}": "${trimmed}".`,
          }
        }
        row[column.key] = parsed.value
        continue
      }

      row[column.key] = trimmed
    }
    rows.push(row)
  }

  return { ok: true, rows, rowCount: rows.length, columnCount: width }
}

export function applyPastedReadings({
  existingRows,
  parsedRows,
  startRowIndex,
  columns,
}: {
  existingRows: Array<Record<string, unknown>>
  parsedRows: Array<Record<string, unknown>>
  startRowIndex: number
  columns: MethodTableColumn[]
}): Array<Record<string, unknown>> {
  const blankRow = (): Record<string, unknown> =>
    Object.fromEntries(
      columns.map((column) => [
        column.key,
        column.type === 'number' ? null : '',
      ]),
    )

  const totalLength = Math.max(
    existingRows.length,
    startRowIndex + parsedRows.length,
  )

  const result: Array<Record<string, unknown>> = []
  for (let rowIndex = 0; rowIndex < totalLength; rowIndex++) {
    const existing = existingRows[rowIndex]
    result.push(existing ? { ...existing } : blankRow())
  }

  parsedRows.forEach((parsedRow, parsedIndex) => {
    const targetIndex = startRowIndex + parsedIndex
    result[targetIndex] = { ...result[targetIndex], ...parsedRow }
  })

  return result
}

type GridPasteOrientation = 'pointRows' | 'pointColumns'

export type GridPasteReading = {
  orientation: GridPasteOrientation
  rows: Array<Record<string, unknown>>
  pointCount: number
  columns: MethodTableColumn[]
}

export type PlanGridPasteResult =
  | {
      ok: true
      reading: GridPasteReading
      alternative: GridPasteReading | null
    }
  | {
      ok: false
      error: string
      hiddenColumn: MethodTableColumn | null
    }

function readPointRows({
  matrix,
  width,
  columns,
  startKey,
  isShown,
}: {
  matrix: string[][]
  width: number
  columns: MethodTableColumn[]
  startKey: string
  isShown: (column: MethodTableColumn) => boolean
}):
  | { ok: true; reading: GridPasteReading }
  | { ok: false; error: string; hiddenColumn: MethodTableColumn | null } {
  const start = columns.findIndex((column) => column.key === startKey)
  if (start < 0) {
    return {
      ok: false,
      error: t`Coluna de destino inválida para a colagem.`,
      hiddenColumn: null,
    }
  }
  if (start + width > columns.length) {
    return {
      ok: false,
      error: t`O conteúdo colado tem mais colunas do que a tabela comporta a partir desta coluna.`,
      hiddenColumn: null,
    }
  }
  const target = columns.slice(start, start + width)
  const hidden = target.find((column) => !isShown(column))
  if (hidden) {
    const columnLabel = hidden.label
    return {
      ok: false,
      error: t`A colagem chegaria à coluna "${columnLabel}", que não está visível na grade. Nada foi colado.`,
      hiddenColumn: hidden,
    }
  }
  const parsed = readMatrix(matrix, width, target)
  if (!parsed.ok) return { ...parsed, hiddenColumn: null }
  return {
    ok: true,
    reading: {
      orientation: 'pointRows',
      rows: parsed.rows,
      pointCount: parsed.rowCount,
      columns: target,
    },
  }
}

function readPointColumns({
  matrix,
  width,
  quantities,
  startKey,
}: {
  matrix: string[][]
  width: number
  quantities: MethodTableColumn[]
  startKey: string
}): { ok: true; reading: GridPasteReading } | { ok: false; error: string } {
  const start = quantities.findIndex((column) => column.key === startKey)
  if (start < 0 || start + matrix.length > quantities.length) {
    return {
      ok: false,
      error: t`O conteúdo colado tem mais linhas do que as grandezas mostradas a partir desta.`,
    }
  }
  const target = quantities.slice(start, start + matrix.length)
  const transposed = Array.from({ length: width }, (_, column) =>
    matrix.map((cells) => cells[column] ?? ''),
  )
  const parsed = readMatrix(transposed, target.length, target)
  if (!parsed.ok) return parsed
  return {
    ok: true,
    reading: {
      orientation: 'pointColumns',
      rows: parsed.rows,
      pointCount: parsed.rowCount,
      columns: target,
    },
  }
}

export function planGridPaste({
  text,
  columns,
  quantities,
  startKey,
  isShown,
}: {
  text: string
  columns: MethodTableColumn[]
  quantities: MethodTableColumn[]
  startKey: string
  isShown: (column: MethodTableColumn) => boolean
}): PlanGridPasteResult {
  const clipboard = parseClipboardMatrix(text)
  if (!clipboard.ok) {
    return { ok: false, error: clipboard.error, hiddenColumn: null }
  }
  const { rows: matrix, width } = clipboard
  const pointRows = readPointRows({ matrix, width, columns, startKey, isShown })
  if (!pointRows.ok && pointRows.hiddenColumn) return pointRows
  const pointColumns = readPointColumns({ matrix, width, quantities, startKey })

  if (pointRows.ok) {
    const single = matrix.length === 1 && width === 1
    return {
      ok: true,
      reading: pointRows.reading,
      alternative: pointColumns.ok && !single ? pointColumns.reading : null,
    }
  }
  if (pointColumns.ok) {
    return { ok: true, reading: pointColumns.reading, alternative: null }
  }
  return pointRows
}
