import { describe, expect, it } from 'vitest'

import {
  emptyLaboratoryValidation,
  laboratoryValidationBody,
  measurementModelOptions,
  previewScenarioOptions,
} from './validation-record-form'

const SCENARIOS = previewScenarioOptions({
  previewScenarios: [{ key: 'h1', label: 'Ponto 100 g', inputs: {} }],
})
const RESULTS = measurementModelOptions({
  measurementModels: [
    { key: 'erro_indicacao', label: 'Erro de indicação (E)' },
  ],
})

describe("the laboratory's validation form", () => {
  it('offers the evidence scenarios and the method’s models', () => {
    expect(SCENARIOS).toEqual([{ key: 'h1', label: 'Ponto 100 g' }])
    expect(RESULTS).toEqual([
      { key: 'erro_indicacao', label: 'Erro de indicação (E)' },
    ])
  })

  it('refuses an empty form with one sentence per missing part', () => {
    const result = laboratoryValidationBody(
      emptyLaboratoryValidation(SCENARIOS, RESULTS),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors).toEqual([
      'Descreva o uso pretendido: o que o método mede, em que faixa e para quê',
      'Descreva os requisitos que o método precisa cumprir, como a incerteza alvo',
      'Diga com que resultado de referência o laboratório comparou o método e de onde ele vem',
      'Escreva o valor como um número decimal, com ponto',
      'Declare se o método é adequado ao uso pretendido, e com que limites',
    ])
  })

  it('takes a decimal comma, a 1-based point and an optional reference U', () => {
    const form = {
      ...emptyLaboratoryValidation(SCENARIOS, RESULTS),
      intendedUse: 'Balanças classe II',
      requirements: 'U ≤ 0,005 g',
      reference: 'Certificado RBC 1234',
      statement: 'Adequado',
    }
    const [comparison] = form.comparisons
    if (!comparison) throw new Error('no comparison')
    expect(
      laboratoryValidationBody({
        ...form,
        comparisons: [
          {
            ...comparison,
            point: '2',
            referenceValue: '0,0010',
            referenceExpandedUncertainty: '',
          },
        ],
      }),
    ).toEqual({
      ok: true,
      body: {
        intendedUse: 'Balanças classe II',
        requirements: 'U ≤ 0,005 g',
        reference: 'Certificado RBC 1234',
        statement: 'Adequado',
        comparisons: [
          {
            scenarioKey: 'h1',
            resultKey: 'erro_indicacao',
            row: 1,
            referenceValue: '0.0010',
            referenceExpandedUncertainty: null,
          },
        ],
      },
    })
    const zero = laboratoryValidationBody({
      ...form,
      comparisons: [{ ...comparison, point: '0', referenceValue: '1' }],
    })
    expect(zero).toEqual({
      ok: false,
      errors: [
        'O ponto é o número da linha na tabela do cenário, a partir de 1',
      ],
    })
  })
})
