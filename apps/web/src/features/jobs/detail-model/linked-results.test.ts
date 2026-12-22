import { withFormatLocale } from '@calibra-facil/shared/format'
import { describe, expect, it } from 'vitest'

import { buildLinkedResults } from './linked-results'

describe('the linked results of a recorded execution', () => {
  it('lists each joint evaluation by point, with the models by their labels and r to three decimals', () => {
    const results = {
      __compiledExecution: {
        jointResults: [
          {
            group: 'antes',
            row: 1,
            models: ['antes', 'apos', 'mudanca'],
            covariance: [
              ['0.0073', '0.0064', '-0.0008'],
              ['0.0064', '0.0073', '0.0008'],
              ['-0.0008', '0.0008', '0.0017'],
            ],
            correlation: [
              ['1', '0.8847', '-0.2'],
              ['0.8847', '1', '0.2'],
              ['-0.2', '0.2', '1'],
            ],
          },
        ],
      },
    }
    const models = [
      { key: 'antes', label: 'Erro antes do ajuste' },
      { key: 'apos', label: 'Erro após o ajuste' },
      { key: 'mudanca', label: 'Mudança pelo ajuste' },
    ]
    expect(buildLinkedResults(models, results)).toEqual([
      {
        key: 'antes:1',
        row: 1,
        labels: [
          'Erro antes do ajuste',
          'Erro após o ajuste',
          'Mudança pelo ajuste',
        ],
        correlation: [
          ['1,000', '0,885', '-0,200'],
          ['0,885', '1,000', '0,200'],
          ['-0,200', '0,200', '1,000'],
        ],
      },
    ])
  })

  it('a record without joint evaluations has none', () => {
    expect(buildLinkedResults([], { __compiledExecution: {} })).toEqual([])
    expect(buildLinkedResults([], null)).toEqual([])
  })
})

describe('the correlation of linked results, written as the reports write numbers', () => {
  it('rounds r half to even to three decimals and writes the locale’s separator and minus sign', () => {
    const results = {
      __compiledExecution: {
        jointResults: [
          {
            group: 'g',
            row: null,
            models: ['a', 'b'],
            covariance: [
              ['1', '0'],
              ['0', '1'],
            ],
            correlation: [
              ['1', '-0.5885'],
              ['-0.5885', '1'],
            ],
          },
        ],
      },
    }
    const read = (locale: string) =>
      withFormatLocale(locale, () => buildLinkedResults([], results))[0]
        ?.correlation[0]?.[1]
    expect(read('pt-BR')).toBe('-0,588')
    expect(read('en')).toBe('-0.588')
    expect(read('sv')).toBe('\u22120,588')
  })
})
