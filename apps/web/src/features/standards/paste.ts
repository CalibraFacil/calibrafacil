import { t } from '@lingui/core/macro'

import {
  readNumberInput,
  usesDecimalComma,
} from '@calibra-facil/shared/number-input'

import { parseClipboardMatrix } from '@/lib/clipboard-table'

import type { StandardCertifiedValueFormData } from './forms'

const CERTIFIED_VALUE_PASTE_COLUMNS = [
  'nominal',
  'authentication',
  'value',
  'uncertainty',
  'unit',
  'maxError',
  'drift',
  'buoyancy',
  'coverageFactor',
] as const satisfies readonly (keyof StandardCertifiedValueFormData)[]

type CertifiedValuePasteColumn = (typeof CERTIFIED_VALUE_PASTE_COLUMNS)[number]

const NUMERIC_CERTIFIED_VALUE_COLUMNS: ReadonlySet<CertifiedValuePasteColumn> =
  new Set([
    'value',
    'uncertainty',
    'maxError',
    'drift',
    'buoyancy',
    'coverageFactor',
  ])

export type ParsedCertifiedValuePaste =
  | {
      ok: true
      rows: Array<Partial<StandardCertifiedValueFormData>>
      columnCount: number
    }
  | { ok: false; error: string }

export function parsePastedCertifiedValues({
  text,
  startColumnIndex = 0,
}: {
  text: string
  startColumnIndex?: number
}): ParsedCertifiedValuePaste {
  if (
    startColumnIndex < 0 ||
    startColumnIndex >= CERTIFIED_VALUE_PASTE_COLUMNS.length
  ) {
    return { ok: false, error: t`Coluna de destino inválida para a colagem.` }
  }

  const clipboard = parseClipboardMatrix(text)
  if (!clipboard.ok) {
    return { ok: false, error: clipboard.error }
  }

  if (
    startColumnIndex + clipboard.width >
    CERTIFIED_VALUE_PASTE_COLUMNS.length
  ) {
    return {
      ok: false,
      error: t`O conteúdo colado tem mais colunas do que a tabela comporta a partir desta coluna.`,
    }
  }

  const targetColumns = CERTIFIED_VALUE_PASTE_COLUMNS.slice(
    startColumnIndex,
    startColumnIndex + clipboard.width,
  )

  const rows: Array<Partial<StandardCertifiedValueFormData>> = []

  for (const cells of clipboard.rows) {
    const row: Partial<StandardCertifiedValueFormData> = {}

    for (const [columnOffset, column] of targetColumns.entries()) {
      const cell = (cells[columnOffset] ?? '').trim()

      if (cell === '' || !NUMERIC_CERTIFIED_VALUE_COLUMNS.has(column)) {
        row[column] = cell
        continue
      }

      if (!readNumberInput(cell).ok) {
        return {
          ok: false,
          error: usesDecimalComma()
            ? t`"${cell}" não é um número válido. Use ponto ou vírgula como separador decimal, sem separador de milhar.`
            : t`"${cell}" não é um número válido. Use o ponto como separador decimal, sem separador de milhar.`,
        }
      }

      row[column] = cell.replace(',', '.')
    }

    rows.push(row)
  }

  return { ok: true, rows, columnCount: clipboard.width }
}

export function applyPastedCertifiedValues({
  current,
  parsed,
  startRowIndex = 0,
  createEmptyRow,
}: {
  current: StandardCertifiedValueFormData[]
  parsed: Array<Partial<StandardCertifiedValueFormData>>
  startRowIndex?: number
  createEmptyRow: () => StandardCertifiedValueFormData
}): StandardCertifiedValueFormData[] {
  const next = [...current]

  parsed.forEach((patch, offset) => {
    const targetIndex = startRowIndex + offset
    while (next.length <= targetIndex) {
      next.push(createEmptyRow())
    }
    next[targetIndex] = { ...next[targetIndex], ...patch }
  })

  return next
}
