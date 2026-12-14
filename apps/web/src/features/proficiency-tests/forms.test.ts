import { describe, expect, it } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import {
  emptyPtResultPointForm,
  parsePtPlanItemForm,
  parsePtResultsForm,
  parseResultNumber,
  ptResultFieldApplies,
  parsePtRoundForm,
  type PtResultPointFormData,
  type PtRoundFormData,
} from './forms'

const fieldsOf = (scoreType: PtResultPointFormData['scoreType']) =>
  (
    [
      'labValue',
      'labUncertainty',
      'refValue',
      'refUncertainty',
      'sigmaPt',
    ] as const
  ).filter((key) => ptResultFieldApplies(scoreType, key))

describe('proficiency-tests feature forms', () => {
  it('builds and validates PT round create payloads', () => {
    const result = parsePtRoundForm(
      validPtRoundForm(),
      // Date pickers hand over local midnight of the days chosen.
      new Date(2026, 1, 1),
      new Date(2026, 3, 10),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        activityType: 'proficiency_test',
        provider: 'Rede Metrológica RS',
        ptRound: 'EP-MASSA-2026-01',
        scopePart: 'Massa — pesos classe M1',
      },
    })
    // Calendar days travel as the days picked.
    expect(result.success && result.data.registrationDate).toBe('2026-02-01')
    expect(result.success && result.data.standardId).toBe(7)
  })

  it('maps PT round schema issues to form fields', () => {
    const result = parsePtRoundForm(
      { ...validPtRoundForm(), provider: 'a', scopePart: '' },
      undefined,
      undefined,
    )

    expect(result).toMatchObject({
      success: false,
      fieldErrors: [
        { field: 'provider', message: 'Provedor é obrigatório' },
        { field: 'scopePart', message: 'Parte do escopo é obrigatória' },
      ],
    })
  })

  it('builds and validates PT results payloads (happy path)', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...emptyPtResultPointForm(),
            label: '1 kg nominal',
            unit: 'mg',
            scoreType: 'en',
            labValue: '1000.02',
            labUncertainty: '0.05',
            refValue: '1000.00',
            refUncertainty: '0.02',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        results: [
          {
            label: '1 kg nominal',
            unit: 'mg',
            scoreType: 'en',
            labValue: 1000.02,
            labUncertainty: 0.05,
            refValue: 1000,
            refUncertainty: 0.02,
          },
        ],
      },
    })
    expect(result.success && result.data.resultReportedAt).toContain(
      '2026-06-15T',
    )
  })

  it('refuses a negative uncertainty and a zero σ_pt in pt-BR, on their own inputs', () => {
    expect(
      parsePtResultsForm(
        {
          results: [{ ...validEnResultPoint(), labUncertainty: '-0,05' }],
        },
        new Date('2026-06-15T00:00:00.000Z'),
      ),
    ).toMatchObject({
      success: false,
      message: 'Ponto 1 (1 kg nominal): A incerteza não pode ser negativa',
      point: {
        index: 0,
        field: 'labUncertainty',
        message: 'A incerteza não pode ser negativa',
      },
    })
    expect(
      parsePtResultsForm(
        {
          results: [{ ...validEnResultPoint(), refUncertainty: '-1' }],
        },
        new Date('2026-06-15T00:00:00.000Z'),
      ),
    ).toMatchObject({
      success: false,
      point: { field: 'refUncertainty' },
    })
    expect(
      parsePtResultsForm(
        {
          results: [
            {
              ...validEnResultPoint(),
              scoreType: 'z',
              sigmaPt: '0',
            },
          ],
        },
        new Date('2026-06-15T00:00:00.000Z'),
      ),
    ).toMatchObject({
      success: false,
      message: 'Ponto 1 (1 kg nominal): σ_pt deve ser maior que zero',
      point: {
        index: 0,
        field: 'sigmaPt',
        message: 'σ_pt deve ser maior que zero',
      },
    })
  })

  it('refuses a plan frequency that is not a whole positive number, in pt-BR', () => {
    for (const [typed, message] of [
      ['abc', 'Informe a frequência em meses'],
      ['1,5', 'Informe a frequência em meses'],
      ['0', 'A frequência deve ser maior que zero'],
      ['-6', 'A frequência deve ser maior que zero'],
      ['121', 'Frequência máxima de 120 meses'],
    ] as const) {
      expect(
        parsePtPlanItemForm(
          {
            scopePart: 'Massa',
            riskJustification: '',
            frequencyMonths: typed,
          },
          undefined,
        ),
      ).toMatchObject({
        success: false,
        fieldErrors: [{ field: 'frequencyMonths', message }],
      })
    }
  })

  it('requires lab uncertainty for En scores', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...validEnResultPoint(),
            labUncertainty: '',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: false,
      message:
        'Ponto 1 (1 kg nominal): Incerteza do laboratório é obrigatória para En/ζ',
      fieldErrors: [
        {
          field: 'results',
          message: 'Incerteza do laboratório é obrigatória para En/ζ',
        },
      ],
    })
  })

  it('requires sigma_pt for z scores', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...emptyPtResultPointForm(),
            label: 'Ponto 100 mm',
            scoreType: 'z',
            labValue: '100.01',
            refValue: '100.00',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Ponto 1 (Ponto 100 mm): σ_pt é obrigatório para escores z/z′',
      fieldErrors: [
        {
          field: 'results',
          message: 'σ_pt é obrigatório para escores z/z′',
        },
      ],
    })
  })

  it('requires the provider report date', () => {
    const result = parsePtResultsForm(
      { results: [validEnResultPoint()] },
      undefined,
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Data do relatório do provedor é obrigatória',
    })
  })

  it('rejects points missing measured values before schema coercion', () => {
    const result = parsePtResultsForm(
      {
        results: [{ ...validEnResultPoint(), labValue: '' }],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Ponto 1 (1 kg nominal): informe o valor do laboratório',
    })
  })

  it('reads the pt-BR decimal comma', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...validEnResultPoint(),
            labValue: '1000,02',
            labUncertainty: '0,05',
            refValue: '1000,00',
            refUncertainty: '0,02',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        results: [
          {
            labValue: 1000.02,
            labUncertainty: 0.05,
            refValue: 1000,
            refUncertainty: 0.02,
          },
        ],
      },
    })
  })

  it('refuses an ambiguous "1.000" instead of reading it as 1, and names the point and field', () => {
    const result = parsePtResultsForm(
      { results: [{ ...validEnResultPoint(), labValue: '1.000' }] },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result.success).toBe(false)
    expect(!result.success && result.message).toMatch(
      /^Ponto 1 \(1 kg nominal\): valor do laboratório “1\.000” é ambíguo/,
    )
    // Not ambiguous: a grouping cannot start with 0.
    expect(parseResultNumber('0.123')).toEqual({ ok: true, value: 0.123 })
    expect(parseResultNumber('1000.02')).toEqual({ ok: true, value: 1000.02 })
  })

  it('accepts the pt-BR grouping the app itself displays ("1.000,0011")', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...validEnResultPoint(),
            labValue: '1.000,0011',
            labUncertainty: '0,0006',
            refValue: '1.000,0000',
            refUncertainty: '0,02',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        results: [
          { labValue: 1000.0011, refValue: 1000, labUncertainty: 0.0006 },
        ],
      },
    })
    expect(parseResultNumber('1.000,0011')).toEqual({
      ok: true,
      value: 1000.0011,
    })
  })

  it('offers both readings of an ambiguous value', () => {
    expect(parseResultNumber('1.000')).toEqual({
      ok: false,
      reason:
        '“1.000” é ambíguo: quis dizer 1,000 ou 1000? Use a vírgula como separador decimal',
    })
  })

  it('names the field of a value that is not a number', () => {
    const result = parsePtResultsForm(
      {
        results: [
          validEnResultPoint(),
          { ...validEnResultPoint(), label: '', refUncertainty: 'abc' },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Ponto 2: incerteza da referência “abc” não é um número',
    })
  })

  it('neither refuses nor sends a field the score type does not use', () => {
    const result = parsePtResultsForm(
      {
        results: [
          {
            ...emptyPtResultPointForm(),
            label: 'Ponto 100 mm',
            scoreType: 'z',
            labValue: '100,01',
            refValue: '100,00',
            sigmaPt: '0,10',
            // Typed while the score type was En, then switched to z: stale.
            labUncertainty: 'abc',
            refUncertainty: '1.000',
          },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )

    expect(result.success).toBe(true)
    const point = result.success ? result.data.results[0] : undefined
    expect(point).toMatchObject({ labValue: 100.01, sigmaPt: 0.1 })
    expect(point).not.toHaveProperty('labUncertainty')
    expect(point).not.toHaveProperty('refUncertainty')
  })

  it('applies one rule per score type to the fields', () => {
    expect(fieldsOf('en')).toEqual([
      'labValue',
      'labUncertainty',
      'refValue',
      'refUncertainty',
    ])
    expect(fieldsOf('zeta')).toEqual(fieldsOf('en'))
    expect(fieldsOf('z')).toEqual(['labValue', 'refValue', 'sigmaPt'])
    expect(fieldsOf('z_prime')).toEqual([
      'labValue',
      'refValue',
      'refUncertainty',
      'sigmaPt',
    ])
  })

  it('names the point and input that failed', () => {
    const missing = parsePtResultsForm(
      {
        results: [
          validEnResultPoint(),
          { ...validEnResultPoint(), labValue: '' },
        ],
      },
      new Date('2026-06-15T00:00:00.000Z'),
    )
    expect(!missing.success && missing.point).toEqual({
      index: 1,
      field: 'labValue',
      message: 'Informe o valor do laboratório',
    })

    const notNumber = parsePtResultsForm(
      { results: [{ ...validEnResultPoint(), refUncertainty: 'abc' }] },
      new Date('2026-06-15T00:00:00.000Z'),
    )
    expect(!notNumber.success && notNumber.point).toMatchObject({
      index: 0,
      field: 'refUncertainty',
      message: '“abc” não é um número',
    })

    // A refusal of the schema (En needs the lab uncertainty) points at it too.
    const schema = parsePtResultsForm(
      { results: [{ ...validEnResultPoint(), labUncertainty: '' }] },
      new Date('2026-06-15T00:00:00.000Z'),
    )
    expect(!schema.success && schema.point).toEqual({
      index: 0,
      field: 'labUncertainty',
      message: 'Incerteza do laboratório é obrigatória para En/ζ',
    })
  })

  it('builds PT plan item payloads with the default 48-month cycle', () => {
    const result = parsePtPlanItemForm(
      {
        scopePart: 'Massa — pesos classe M1',
        riskJustification: '',
        frequencyMonths: '',
      },
      new Date('2025-03-01T00:00:00.000Z'),
    )

    expect(result).toMatchObject({
      success: true,
      data: {
        scopePart: 'Massa — pesos classe M1',
        frequencyMonths: 48,
      },
    })
    expect(result.success && result.data.riskJustification).toBeUndefined()
  })

  it('maps PT plan schema issues to form fields', () => {
    const result = parsePtPlanItemForm(
      {
        scopePart: 'Massa',
        riskJustification: '',
        frequencyMonths: '240',
      },
      undefined,
    )

    expect(result).toMatchObject({
      success: false,
      message: 'Frequência máxima de 120 meses',
      fieldErrors: [
        { field: 'frequencyMonths', message: 'Frequência máxima de 120 meses' },
      ],
    })
  })
})

function validPtRoundForm(): PtRoundFormData {
  return {
    activityType: 'proficiency_test',
    provider: 'Rede Metrológica RS',
    providerAccreditation: '',
    ptRound: 'EP-MASSA-2026-01',
    scopePart: 'Massa — pesos classe M1',
    metrologyKind: 'massa',
    standardId: '7',
    notes: '',
  }
}

function validEnResultPoint(): PtResultPointFormData {
  return {
    ...emptyPtResultPointForm(),
    label: '1 kg nominal',
    scoreType: 'en',
    labValue: '1000.02',
    labUncertainty: '0.05',
    refValue: '1000.00',
    refUncertainty: '0.02',
  }
}

describe('parseResultNumber in en', () => {
  it('reads en grouping and refuses what pt-BR would read differently', () => {
    setFormatLocale('en')
    try {
      expect(parseResultNumber('1,000.0011')).toEqual({
        ok: true,
        value: 1000.0011,
      })
      expect(parseResultNumber('0.05')).toEqual({ ok: true, value: 0.05 })
      expect(parseResultNumber('1,000')).toEqual({
        ok: false,
        reason:
          '“1,000” é ambíguo: quis dizer 1.000 ou 1000? Use o ponto como separador decimal',
      })
      expect(parseResultNumber('1000,02')).toEqual({
        ok: false,
        reason:
          '“1000,02”: use o ponto como separador decimal e a vírgula só para milhares',
      })
    } finally {
      setFormatLocale('pt-BR')
    }
  })
})
