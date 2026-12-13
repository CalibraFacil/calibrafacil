import { describe, expect, it } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import {
  parseChartConfigForm,
  parseControlChartForm,
  parseReadingForm,
} from './forms'

describe('spc feature forms', () => {
  it('builds and validates control chart create payloads', () => {
    const result = parseControlChartForm({
      standardId: '12',
      parameter: 'Ponto 100 g',
      chartType: 'i_mr',
      baselineWindow: '20',
      subgroupSize: '',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        standardId: 12,
        parameter: 'Ponto 100 g',
        chartType: 'i_mr',
        params: { baselineWindow: 20 },
      },
    })
  })

  it('requires a reference standard for new charts', () => {
    const result = parseControlChartForm({
      standardId: '',
      parameter: 'Ponto 100 g',
      chartType: 'i_mr',
      baselineWindow: '',
      subgroupSize: '',
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Selecione o padrão de referência',
    })
  })

  it('maps control chart schema issues to form fields', () => {
    const result = parseControlChartForm({
      standardId: '12',
      parameter: '',
      chartType: 'xbar_r',
      baselineWindow: '',
      subgroupSize: '4',
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Informe o parâmetro ou ponto de medição',
      fieldErrors: [
        {
          field: 'parameter',
          message: 'Informe o parâmetro ou ponto de medição',
        },
      ],
    })
  })

  it('marks every refused field of a new chart, with the window and subgroup rule of the configuration', () => {
    expect(
      parseControlChartForm({
        standardId: '',
        parameter: '  ',
        chartType: 'xbar_r',
        baselineWindow: '2',
        subgroupSize: '11',
      }),
    ).toEqual({
      success: false,
      message: 'Selecione o padrão de referência',
      fieldErrors: [
        { field: 'standardId', message: 'Selecione o padrão de referência' },
        {
          field: 'parameter',
          message: 'Informe o parâmetro ou ponto de medição',
        },
        { field: 'baselineWindow', message: 'Use um valor de 4 a 200' },
        { field: 'subgroupSize', message: 'Use um valor de 2 a 10' },
      ],
    })
    expect(
      parseControlChartForm({
        standardId: '12',
        parameter: 'Ponto 100 g',
        chartType: 'i_mr',
        baselineWindow: '20,5',
        subgroupSize: '',
      }),
    ).toMatchObject({
      success: false,
      message: 'Janela base: informe um número inteiro',
      fieldErrors: [
        { field: 'baselineWindow', message: 'Informe um número inteiro' },
      ],
    })
  })

  it('neither refuses nor sends a stale subgroup size on a chart type without one', () => {
    const result = parseControlChartForm({
      standardId: '12',
      parameter: 'Ponto 100 g',
      chartType: 'i_mr',
      baselineWindow: '',
      subgroupSize: '99',
    })
    expect(result).toMatchObject({ success: true })
    expect(result.success && result.data.params).toBeUndefined()
  })

  it('builds chart config update payloads', () => {
    const result = parseChartConfigForm({
      chartType: 'xbar_r',
      baselineWindow: '25',
      subgroupSize: '5',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        chartType: 'xbar_r',
        params: { baselineWindow: 25, subgroupSize: 5 },
      },
    })
  })

  it('refuses a chart window or subgroup out of range on the field, in pt-BR', () => {
    expect(
      parseChartConfigForm({
        chartType: 'i_mr',
        baselineWindow: '2',
        subgroupSize: '',
      }),
    ).toMatchObject({
      success: false,
      fieldErrors: [
        { field: 'baselineWindow', message: 'Use um valor de 4 a 200' },
      ],
    })
    expect(
      parseChartConfigForm({
        chartType: 'xbar_r',
        baselineWindow: '20',
        subgroupSize: '2,5',
      }),
    ).toMatchObject({
      success: false,
      fieldErrors: [
        { field: 'subgroupSize', message: 'Informe um número inteiro' },
      ],
    })
  })

  it('builds and validates check-standard reading payloads (happy path)', () => {
    const result = parseReadingForm(12, 'Ponto 100 g', {
      value: '100,003',
      uncertainty: '0,002',
      measuredAt: '2026-07-01T09:30',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        standardId: 12,
        parameter: 'Ponto 100 g',
        value: 100.003,
        uncertainty: 0.002,
      },
    })
    expect(result.success && result.data.measuredAt).toContain('2026-07-01T')
  })

  it('refuses "100.003" instead of reading it as 100003, offering both readings', () => {
    const result = parseReadingForm(12, 'Ponto 100 g', {
      value: '100.003',
      uncertainty: '',
      measuredAt: '2026-07-01T09:30',
    })

    expect(result).toEqual({
      success: false,
      message:
        'Valor medido “100.003” é ambíguo: quis dizer 100,003 ou 100003? Use a vírgula como separador decimal',
      fieldErrors: [
        {
          field: 'value',
          message:
            '“100.003” é ambíguo: quis dizer 100,003 ou 100003? Use a vírgula como separador decimal',
        },
      ],
    })
  })

  it('refuses an ambiguous uncertainty and names that field', () => {
    expect(
      parseReadingForm(12, 'Ponto 100 g', {
        value: '100,003',
        uncertainty: '0.002',
        measuredAt: '2026-07-01T09:30',
      }),
    ).toMatchObject({ success: true, data: { uncertainty: 0.002 } })
    expect(
      parseReadingForm(12, 'Ponto 100 g', {
        value: '100,003',
        uncertainty: '1.002',
        measuredAt: '2026-07-01T09:30',
      }),
    ).toMatchObject({
      success: false,
      message: expect.stringMatching(/^Incerteza “1\.002” é ambíguo/),
      fieldErrors: [{ field: 'uncertainty' }],
    })
  })

  it('refuses a negative uncertainty on its field in pt-BR (never the schema’s English)', () => {
    expect(
      parseReadingForm(12, 'Ponto 100 g', {
        value: '100,003',
        uncertainty: '-0,002',
        measuredAt: '2026-07-01T09:30',
      }),
    ).toEqual({
      success: false,
      message: 'A incerteza não pode ser negativa',
      fieldErrors: [
        { field: 'uncertainty', message: 'A incerteza não pode ser negativa' },
      ],
    })
  })

  it('reads the grouping the app itself shows in a reading', () => {
    expect(
      parseReadingForm(12, 'Ponto 1 kg', {
        value: '1.000,0011',
        uncertainty: '',
        measuredAt: '2026-07-01T09:30',
      }),
    ).toMatchObject({ success: true, data: { value: 1000.0011 } })
  })

  it('reads the pt-BR decimal comma in a reading', () => {
    const result = parseReadingForm(12, 'Ponto 100 g', {
      value: '100,003',
      uncertainty: '0,002',
      measuredAt: '2026-07-01T09:30',
    })

    expect(result).toMatchObject({
      success: true,
      data: { value: 100.003, uncertainty: 0.002 },
    })
  })

  it('names the field of a reading that is not a number', () => {
    expect(
      parseReadingForm(12, 'Ponto 100 g', {
        value: '10x',
        uncertainty: '',
        measuredAt: '2026-07-01T09:30',
      }),
    ).toMatchObject({
      success: false,
      message: 'Valor medido “10x” não é um número',
    })
  })

  it('rejects invalid measurement dates', () => {
    const result = parseReadingForm(12, 'Ponto 100 g', {
      value: '100,003',
      uncertainty: '',
      measuredAt: 'não-é-data',
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Data da medição inválida',
      fieldErrors: [
        { field: 'measuredAt', message: 'Data da medição inválida' },
      ],
    })
  })

  it('rejects readings without a measured value', () => {
    const result = parseReadingForm(12, 'Ponto 100 g', {
      value: '',
      uncertainty: '',
      measuredAt: '2026-07-01T09:30',
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Informe o valor medido',
      fieldErrors: [{ field: 'value', message: 'Informe o valor medido' }],
    })
  })
})

describe('spc reading form in en', () => {
  it('reads the en number and refuses a decimal comma, naming the field', () => {
    setFormatLocale('en')
    try {
      expect(
        parseReadingForm(12, 'Ponto 100 g', {
          value: '1,000.003',
          uncertainty: '0.002',
          measuredAt: '2026-07-01T09:30',
        }),
      ).toMatchObject({
        success: true,
        data: { value: 1000.003, uncertainty: 0.002 },
      })
      expect(
        parseReadingForm(12, 'Ponto 100 g', {
          value: '100,003',
          uncertainty: '',
          measuredAt: '2026-07-01T09:30',
        }),
      ).toEqual({
        success: false,
        message:
          'Valor medido “100,003” é ambíguo: quis dizer 100.003 ou 100003? Use o ponto como separador decimal',
        fieldErrors: [
          {
            field: 'value',
            message:
              '“100,003” é ambíguo: quis dizer 100.003 ou 100003? Use o ponto como separador decimal',
          },
        ],
      })
      expect(
        parseReadingForm(12, 'Ponto 100 g', {
          value: '100',
          uncertainty: '0,002',
          measuredAt: '2026-07-01T09:30',
        }),
      ).toMatchObject({
        success: false,
        fieldErrors: [
          {
            field: 'uncertainty',
            message:
              '“0,002”: use o ponto como separador decimal e a vírgula só para milhares',
          },
        ],
      })
    } finally {
      setFormatLocale('pt-BR')
    }
  })
})
