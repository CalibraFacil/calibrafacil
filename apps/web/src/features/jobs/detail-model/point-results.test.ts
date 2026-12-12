import { describe, expect, it } from 'vitest'

/** The no-break space that lines cells up (one mono digit wide). */
const F = '\u00a0'
const P = '\u00a0'

import { alignColumnDecimals, buildPointResults } from './point-results'
import type { AdjustmentSummaryRow, ReviewMethodField } from './types'

const NAWI_TABLE: ReviewMethodField = {
  key: 'pontos_pesagem',
  label: 'Pontos de calibração de pesagem',
  type: 'table',
  columns: [
    {
      key: 'm_ref',
      label: 'Massa convencional (m_ref)',
      type: 'number',
      unit: 'g',
    },
    { key: 'indicacao', label: 'Indicação (I)', type: 'number', unit: 'g' },
    { key: 'k_referencia', label: 'Fator k do padrão', type: 'number' },
    {
      key: 'rep_1',
      label: 'Repetibilidade — leitura 1',
      type: 'number',
      unit: 'g',
    },
  ],
}

const FORMULAS = [
  { outputKey: 'erro', label: 'Erro de indicação (E)', unit: 'g' },
  { outputKey: 'fator_k', label: 'Fator de abrangência (k)' },
  { outputKey: 'u_expandida', label: 'Incerteza expandida (U)', unit: 'g' },
]

const unit = (value?: string | null) => value ?? undefined

describe('results per point', () => {
  it('joins the method point table with the per-point error, U and k (the NAWI record)', () => {
    const table = buildPointResults({
      dataFields: [NAWI_TABLE],
      formulas: FORMULAS,
      displayData: {
        pontos_pesagem: [
          { m_ref: 4.9999994, indicacao: 5, k_referencia: 2, rep_1: 5 },
          { m_ref: 20.0000024, indicacao: 19.9998, k_referencia: 2, rep_1: 20 },
        ],
      },
      displayResults: {
        erro: ['0.0000006', '-0.0002024'],
        u_expandida: [
          '0.00016009460252570937786577932916128',
          '0.00037815334871699378603867420747816',
        ],
        fator_k: ['2.0739991918786496', '2.001968206236136'],
      },
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    })

    expect(table?.columns.map((column) => column.label)).toEqual([
      'Ponto',
      'Massa de referência',
      'Indicação',
      'Erro E',
      'Incerteza U',
      'k',
    ])
    expect(table?.columns.find((c) => c.key === 'uncertainty')?.unit).toBe('g')
    // As the certificate prints the row (NIT-DICLA-021 A.6.3): U at two
    // significant digits, the error and the reference on U's last digit.
    expect(table?.rows.map((row) => row.cells)).toEqual([
      {
        point: '5 g',
        reference: '5,00000',
        // No resolution recorded: the reading keeps its own digits, lined up
        // with "19,9998" by blanks, never zeros (T3).
        indication: `5${P}${F.repeat(4)}`,
        // +0,0000006 on U's grid (0,00016) is zero, and a zero has no sign.
        error: '0,00000',
        uncertainty: '0,00016',
        k: '2,07',
      },
      {
        point: '20 g',
        reference: '20,00000',
        indication: '19,9998',
        error: '-0,00020',
        uncertainty: '0,00038',
        k: '2,00',
      },
    ])
  })

  // CAL-2026-0093 (Marte AUY220, d = 0,1 mg): the record a reviewer compared
  // with its certificate. The table must print what the certificate prints.
  it('prints the AUY220 record as its certificate does: U with its zeros, readings at the resolution', () => {
    const table = buildPointResults({
      dataFields: [
        {
          ...NAWI_TABLE,
          columns: [
            ...(NAWI_TABLE.columns ?? []),
            {
              key: 'resolucao',
              label: 'Resolução (d)',
              type: 'number',
              unit: 'g',
              quantityKind: 'resolution',
            },
          ],
        },
      ],
      formulas: FORMULAS,
      displayData: {
        pontos_pesagem: [
          [9.9999988, 10],
          [20, 19.9999],
          [50.000006, 50.0001],
          [99.999988, 99.9999],
          [200, 200],
        ].map(([m_ref, indicacao]) => ({
          m_ref,
          indicacao,
          resolucao: 0.0001,
        })),
      },
      displayResults: {
        erro: ['0.0000012', '-0.0001', '0.000094', '-0.000088', '0'],
        u_expandida: [
          '0.00021904478702420659382647509658668',
          '0.0003960752062536134505993060390588',
          '0.0008998411255682143432143727134544',
          '0.00179121767406300581366094100868925',
          '0.0035663758769325443184783357705084',
        ],
        fator_k: [
          '2.018280349205883',
          '2.010428854013973',
          '2.000063463197792',
          '2.0000111869354855',
          '2.0000026911604296',
        ],
      },
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    })
    const cells = (key: string) =>
      table?.rows.map((row) => (row.cells[key] ?? '').replaceAll(F, ''))
    // "0,00090", not "0,0009": the zero is U's second significant digit.
    expect(cells('uncertainty')).toEqual([
      '0,00022',
      '0,00040',
      '0,00090',
      '0,0018',
      '0,0036',
    ])
    // A 0,0001 g balance that read 10 showed "10,0000"; never a 5th decimal.
    expect(cells('indication')).toEqual([
      '10,0000',
      '19,9999',
      '50,0001',
      '99,9999',
      '200,0000',
    ])
    // The certificate's "Erro" column, digit for digit.
    expect(cells('error')).toEqual([
      '0,00000',
      '-0,00010',
      '+0,00009',
      '-0,0001',
      '0,0000',
    ])
    expect(cells('reference')).toEqual([
      '10,00000',
      '20,00000',
      '50,00001',
      '100,0000',
      '200,0000',
    ])
    expect(cells('k')).toEqual(['2,02', '2,01', '2,00', '2,00', '2,00'])
  })

  it('keeps the engine digits of a row without U: no zero is padded', () => {
    const table = buildPointResults({
      dataFields: [NAWI_TABLE],
      formulas: [FORMULAS[0] ?? { outputKey: 'erro' }],
      displayData: {
        pontos_pesagem: [{ m_ref: 4.9999994, indicacao: 5 }],
      },
      displayResults: { erro: ['0.0000006'] },
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    })
    expect(table?.rows[0]?.cells).toMatchObject({
      reference: '4,999999',
      indication: '5',
      error: '+0,0000006',
    })
  })

  it('never takes a coverage factor or an uncertainty column for the reference', () => {
    const table = buildPointResults({
      dataFields: [
        {
          key: 'pontos',
          label: 'Pontos',
          type: 'table',
          columns: [
            { key: 'k_referencia', label: 'k', type: 'number' },
            {
              key: 'valor_lido',
              label: 'Valor lido',
              type: 'number',
              unit: 'bar',
            },
          ],
        },
      ],
      formulas: FORMULAS,
      displayData: { pontos: [{ k_referencia: 2, valor_lido: 1.5 }] },
      displayResults: { u_expandida: ['0.01'] },
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    })
    expect(table?.columns.map((column) => column.key)).toEqual([
      'point',
      'uncertainty',
    ])
    expect(table?.rows[0]?.cells.point).toBe('1')
  })

  it('is null when the method stores no per-point results, or no table matches their count', () => {
    const base = {
      dataFields: [NAWI_TABLE],
      formulas: FORMULAS,
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    }
    expect(
      buildPointResults({
        ...base,
        displayData: { pontos_pesagem: [{ m_ref: 1 }] },
        displayResults: { media: 1 },
      }),
    ).toBeNull()
    expect(
      buildPointResults({
        ...base,
        displayData: { pontos_pesagem: [{ m_ref: 1 }] },
        displayResults: { u_expandida: ['0.1', '0.2'] },
      }),
    ).toBeNull()
  })

  it('an adjustment method shows before and after per point with the verdict decidePoint gave it', () => {
    const rows: AdjustmentSummaryRow[] = [
      {
        key: '0',
        point: 100,
        beforeReadings: [100.2],
        afterReadings: [100.01],
        beforeError: 0.2,
        afterError: 0.01,
        beforeMargin: -0.1,
        afterMargin: 0.09,
        beforeUncertainty: 0.02,
        afterUncertainty: 0.02,
      },
    ]
    const table = buildPointResults({
      dataFields: [],
      formulas: [],
      displayData: {},
      displayResults: {},
      displayUnitFor: unit,
      adjustmentRows: rows,
      pointDecisions: [{ key: '0', tone: 'ok', label: 'Conforme' }],
    })
    expect(table?.columns.map((column) => column.label)).toEqual([
      'Ponto',
      'Erro antes',
      'Erro após',
      'Incerteza U',
      'Veredito',
    ])
    // U = 0,02 at two significant digits is "0,020"; each error sits on the
    // grid of its own phase's U (A.6.3), as the certificate prints it.
    expect(table?.rows[0]?.cells).toMatchObject({
      point: '100',
      before: '+0,200',
      after: '+0,010',
      uncertainty: '0,020',
    })
    expect(table?.rows[0]?.decision).toEqual({
      key: '0',
      tone: 'ok',
      label: 'Conforme',
    })
  })
})

const column = (key: string, numeric = true) => ({
  key,
  label: key,
  numeric,
})

describe('decimals down a column (table spec T3)', () => {
  it('pads every numeric cell to the most places its column shows, never rounding', () => {
    const aligned = alignColumnDecimals({
      columns: [
        column('point', false),
        column('error'),
        column('uncertainty'),
        column('k'),
      ],
      rows: [
        {
          key: '0',
          cells: {
            point: '1 g',
            error: '0',
            uncertainty: '0,00016',
            k: '2,00',
          },
        },
        {
          key: '1',
          cells: {
            point: '2 g',
            error: '-0,0001',
            uncertainty: '0,000160',
            k: '2,07',
          },
        },
        {
          key: '2',
          cells: {
            point: '5 g',
            error: '+0,000006',
            uncertainty: '1.234,5',
            k: '-',
          },
        },
      ],
    })
    expect(aligned.rows.map((row) => row.cells)).toEqual([
      {
        point: '1 g',
        error: `0${P}${F.repeat(6)}`,
        uncertainty: `0,00016${F}`,
        k: '2,00',
      },
      {
        point: '2 g',
        error: `-0,0001${F.repeat(2)}`,
        uncertainty: '0,000160',
        k: '2,07',
      },
      // A placeholder stays as it is; thousands separators are kept.
      {
        point: '5 g',
        error: '+0,000006',
        uncertainty: `1.234,5${F.repeat(5)}`,
        k: '-',
      },
    ])
  })

  it('leaves text, placeholders and integer-only columns alone', () => {
    const table = {
      columns: [column('point'), column('note', false)],
      rows: [
        { key: '0', cells: { point: '100', note: '0,5' } },
        { key: '1', cells: { point: '200', note: 'x' } },
      ],
    }
    expect(alignColumnDecimals(table)).toEqual(table)
  })

  it('every cell of a numeric column of a built table has the same places', () => {
    const table = buildPointResults({
      dataFields: [NAWI_TABLE],
      formulas: FORMULAS,
      displayData: {
        pontos_pesagem: [
          { m_ref: 1, indicacao: 1, k_referencia: 2, rep_1: 1 },
          { m_ref: 2, indicacao: 2.0001, k_referencia: 2, rep_1: 2 },
          { m_ref: 5, indicacao: 5, k_referencia: 2, rep_1: 5 },
        ],
      },
      displayResults: {
        erro: ['0', '-0.0001', '0'],
        u_expandida: ['0.00016', '0.000160', '0.00021'],
        fator_k: ['2', '2', '2'],
      },
      displayUnitFor: unit,
      adjustmentRows: [],
      pointDecisions: [],
    })
    // Same width down each column (blanks count as digits), and no zero the
    // formatter didn't print.
    const width = (cell: string) => cell.replace(/^[^,\u00a0]*/, '').length
    for (const key of ['reference', 'indication', 'error', 'uncertainty']) {
      const widths = new Set(
        table?.rows.map((row) => width(row.cells[key] ?? '')),
      )
      expect(widths.size, key).toBe(1)
    }
    // Each error on its U's grid (0,00016 → five places): the zeros are the
    // rounding's own digits, not padding.
    expect(table?.rows.map((row) => row.cells.error)).toEqual([
      '0,00000',
      '-0,00010',
      '0,00000',
    ])
  })
})
