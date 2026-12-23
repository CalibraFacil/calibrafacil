import { describe, expect, it } from 'vitest'

import { modelResultValues } from './model-results'

const studentRow = {
  value: '0.1',
  combinedStandardUncertainty: '0.0298',
  coverageFactor: '1.959963984540054',
  expandedUncertainty: '0.0584',
  effectiveDegreesOfFreedom: 'Infinity',
  budget: [
    {
      symbol: 'd',
      kind: 'rectangular',
      standardUncertainty: '0.02886751345948128822545744143834455',
      sensitivity: '1',
      share: '0.94',
      metadata: { label: 'Resolução' },
    },
    {
      symbol: 's',
      kind: 'typeA',
      standardUncertainty: '0.006',
      sensitivity: '-1',
      share: '0.06',
    },
  ],
  diagnostics: [
    {
      code: 'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION',
      severity: 'warning',
      params: {
        quantity: 'd',
        distribution: 'rectangular',
        share: '0.94',
        ratio: '0.21',
        coverageFactor: '1.645448267190427',
      },
    },
  ],
}

const retakenRow = {
  ...studentRow,
  coverageFactor: '1.645448267190427',
  expandedUncertainty: '0.049',
  diagnostics: [
    {
      code: 'DIAG_COVERAGE_FACTOR_FIXED',
      severity: 'info',
      params: { coverageFactor: '1.645448267190427' },
    },
    {
      code: 'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION',
      severity: 'warning',
      params: {
        quantity: 'd',
        distribution: 'rectangular',
        share: '0.94',
        ratio: '0.21',
      },
    },
  ],
}

const annotation = {
  taken: 'distribution_factor',
  coverageFactor: '1.689',
  enlargedQuantities: ['s'],
  probability: '0.95',
  quantity: 'd',
  distribution: 'rectangular',
  share: '0.94',
  ratio: '0.21',
  studentT: {
    coverageFactor: '1.959963984540054',
    coverageDegreesOfFreedom: 'Infinity',
    expandedUncertainty: '0.0584',
  },
}

describe('a dominant contribution on the execution and review screens', () => {
  it('says the method took the distribution factor, and what t would have given', () => {
    const { notes } = modelResultValues([
      { key: 'e', result: [retakenRow], dominantDistribution: [annotation] },
    ])
    const [row] = notes.get('e') ?? []
    expect(row).toHaveLength(2)
    expect(row?.[0]).toContain('k = 1,69')
    expect(row?.[0]).toContain('seria 1,96')
    expect(row?.[0]).toContain('distribuição retangular')
    expect(row?.[1]).toContain('ampliadas pelo próprio fator t: “s”')
  })

  it('prints the share as a percentage with the budget view’s digits, and U and k as the certificate rounds them', () => {
    const precise = {
      ...annotation,
      share: '0.986825874574',
      studentT: {
        ...annotation.studentT,
        expandedUncertainty: '0.05842716532451',
      },
    }
    const { notes } = modelResultValues([
      {
        key: 'e',
        result: [{ ...retakenRow, coverageFactor: '1.645448267190427' }],
        dominantDistribution: [precise],
      },
    ])
    const [note] = notes.get('e')?.[0] ?? []
    expect(note).toContain('98,7 % de u_c²')
    expect(note).toContain('U = 0,058')
    expect(note).not.toContain('0,986825874574')
    const { notes: studentNotes } = modelResultValues([
      {
        key: 'e',
        result: [
          {
            ...studentRow,
            diagnostics: [
              {
                ...studentRow.diagnostics[0],
                params: {
                  ...studentRow.diagnostics[0]?.params,
                  share: '0.986825874574',
                  convolutionCoverageFactor: '1.689',
                },
              },
            ],
          },
        ],
      },
    ])
    const [studentNote] = studentNotes.get('e')?.[0] ?? []
    expect(studentNote).toContain('98,7 % de u_c²')
    expect(studentNote).toContain('é 1,69')
  })

  it('says what would cover the probability where the method keeps Student’s t', () => {
    const { notes } = modelResultValues([
      {
        key: 'e',
        result: [studentRow],
        dominantDistribution: [
          { ...annotation, taken: 'student_t', enlargedQuantities: [] },
        ],
      },
    ])
    const [row] = notes.get('e') ?? []
    expect(row).toHaveLength(1)
    expect(row?.[0]).toContain('mantém o fator da distribuição t, 1,96')
    expect(row?.[0]).toContain('seria 1,69')
  })

  it('states no factor in the engine’s diagnostic where the engine withholds it', () => {
    const { notes } = modelResultValues([{ key: 'e', result: [studentRow] }])
    const [row] = notes.get('e') ?? []
    expect(row).toHaveLength(1)
    expect(row?.[0]).toContain('não a distribuição t')
    expect(row?.[0]).not.toContain('1,65')
  })
})

describe('the budget view reads the engine budget', () => {
  it('lists each quantity by its label, its evaluation, its sensitivity, |c·u| and its share', () => {
    const { budgets } = modelResultValues([{ key: 'e', result: studentRow }])
    const [row] = budgets.get('e') ?? []
    expect(row).toEqual([
      {
        key: 'd',
        label: 'Resolução (d)',
        evaluation: 'Retangular',
        sensitivity: '1',
        text: expect.stringMatching(/^0[.,]028868$/),
        share: '0.94',
      },
      {
        key: 's',
        label: 's',
        evaluation: 'Tipo A',
        sensitivity: '-1',
        text: expect.stringMatching(/^0[.,]006$/),
        share: '0.06',
      },
    ])
  })

  it("keeps each row's statement by influences by its fingerprint", () => {
    const { statements } = modelResultValues([
      {
        key: 'e',
        result: [studentRow, studentRow],
        stated: [{ fingerprint: 'stated-result:ab' }, null],
      },
    ])
    expect(statements.get('e')).toEqual(['stated-result:ab', null])
  })
})
