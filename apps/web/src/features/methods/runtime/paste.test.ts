import { describe, expect, it } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import { parsePastedReadings, planGridPaste } from './paste'
import type { MethodTableColumn } from './types'

function col(
  key: string,
  overrides: Partial<MethodTableColumn> = {},
): MethodTableColumn {
  return { key, label: key, type: 'number', ...overrides }
}

/** The method's columns; the grid shows the same quantities in this order. */
const COLUMNS = [col('carga'), col('l1'), col('l2'), col('l3')]
const everyColumn = () => true

describe('planGridPaste: the worksheet grid shows points across', () => {
  it('a shape that reads both ways: one row per point, the other way offered', () => {
    const result = planGridPaste({
      text: '10\t11\n20\t21',
      columns: COLUMNS,
      quantities: COLUMNS,
      startKey: 'carga',
      isShown: everyColumn,
    })
    if (!result.ok) throw new Error(result.error)
    expect(result.reading.orientation).toBe('pointRows')
    expect(result.reading.rows).toEqual([
      { carga: 10, l1: 11 },
      { carga: 20, l1: 21 },
    ])
    expect(result.alternative?.orientation).toBe('pointColumns')
    // Read as the grid shows it: spreadsheet columns are points.
    expect(result.alternative?.rows).toEqual([
      { carga: 10, l1: 20 },
      { carga: 11, l1: 21 },
    ])
  })

  it('a sheet only the grid layout fits is read that way, nothing to offer', () => {
    // 4 quantities × 6 points: one row per point would need 6 columns.
    const text = [
      '100\t200\t300\t400\t500\t600',
      '1\t2\t3\t4\t5\t6',
      '1,1\t2,1\t3,1\t4,1\t5,1\t6,1',
      '1,2\t2,2\t3,2\t4,2\t5,2\t6,2',
    ].join('\n')
    const result = planGridPaste({
      text,
      columns: COLUMNS,
      quantities: COLUMNS,
      startKey: 'carga',
      isShown: everyColumn,
    })
    if (!result.ok) throw new Error(result.error)
    expect(result.reading.orientation).toBe('pointColumns')
    expect(result.reading.pointCount).toBe(6)
    expect(result.reading.rows[5]).toEqual({
      carga: 600,
      l1: 6,
      l2: 6.1,
      l3: 6.2,
    })
    expect(result.alternative).toBeNull()
  })

  it('never writes a column the grid hides, and never guesses the other way instead', () => {
    const result = planGridPaste({
      text: '1\t2\t3',
      columns: COLUMNS,
      quantities: [col('carga'), col('l1')],
      startKey: 'carga',
      isShown: (column) => column.key !== 'l2',
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.hiddenColumn?.key).toBe('l2')
  })

  it('a single cell is not ambiguous', () => {
    const result = planGridPaste({
      text: '5\n',
      columns: COLUMNS,
      quantities: COLUMNS,
      startKey: 'l1',
      isShown: everyColumn,
    })
    if (!result.ok) throw new Error(result.error)
    expect(result.alternative).toBeNull()
    expect(result.reading.rows).toEqual([{ l1: 5 }])
  })

  it('a paste that fits neither way is refused', () => {
    const result = planGridPaste({
      text: '1\t2\t3\n4\t5\t6',
      columns: COLUMNS,
      quantities: COLUMNS,
      startKey: 'l3',
      isShown: everyColumn,
    })
    expect(result.ok).toBe(false)
  })

  it('without grid quantities (cards, the point table) it is the classic paste', () => {
    const result = planGridPaste({
      text: '10\t11\n20\t21',
      columns: COLUMNS,
      quantities: [],
      startKey: 'carga',
      isShown: everyColumn,
    })
    if (!result.ok) throw new Error(result.error)
    expect(result.reading.orientation).toBe('pointRows')
    expect(result.alternative).toBeNull()
  })
})

describe('parsePastedReadings follows the UI language', () => {
  const columns = [col('carga'), col('leitura')]

  it('pt-BR reads the comma (and the point) as it always did', () => {
    const result = parsePastedReadings({ text: '1,5\t2.25', columns })
    if (!result.ok) throw new Error(result.error)
    expect(result.rows).toEqual([{ carga: 1.5, leitura: 2.25 }])
  })

  it('en reads the point and refuses a comma instead of guessing', () => {
    setFormatLocale('en')
    try {
      const read = parsePastedReadings({ text: '1.5\t2.25', columns })
      if (!read.ok) throw new Error(read.error)
      expect(read.rows).toEqual([{ carga: 1.5, leitura: 2.25 }])

      const refused = parsePastedReadings({ text: '1.5\t1,5', columns })
      expect(refused).toEqual({
        ok: false,
        error:
          'Valor não lido na coluna "leitura": “1,5”: use o ponto como separador decimal, sem separador de milhar.',
      })
      expect(parsePastedReadings({ text: 'abc\t1', columns })).toEqual({
        ok: false,
        error: 'Valor não numérico na coluna "carga": "abc".',
      })
    } finally {
      setFormatLocale('pt-BR')
    }
  })
})
