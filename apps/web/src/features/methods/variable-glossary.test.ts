import { describe, expect, it } from 'vitest'

import {
  expressionParts,
  expressionSymbols,
  methodVariable,
  methodVariableGlossary,
  textParts,
} from './variable-glossary'

const METHOD = {
  dataFields: [
    { key: 'resolucao', label: 'Auflösung (d)', type: 'number' },
    {
      key: 'pontos',
      label: 'Wägepunkte',
      type: 'table',
      columns: [
        { key: 'm_ref', label: 'Konventioneller Wägewert (m_ref)' },
        { key: 'leitura', label: 'Anzeige' },
      ],
    },
  ],
  formulas: [
    { outputKey: 'incerteza_padrao', label: 'Standardunsicherheit' },
    { outputKey: 'erro', label: 'Messabweichung (E)' },
  ],
  measurementModels: [
    {
      key: 'modelo',
      label: 'Messabweichung der Anzeige',
      measurand: 'E',
      quantities: [
        {
          symbol: 'u_repetibilidade',
          source: { kind: 'formula', key: 'incerteza_padrao' },
        },
        {
          symbol: 'leitura_ref',
          source: {
            kind: 'table_column',
            tableKey: 'pontos',
            columnKey: 'leitura',
          },
        },
      ],
    },
  ],
}

describe('methodVariable', () => {
  it('reads the symbol a label ends with', () => {
    expect(methodVariable('Konventioneller Wägewert (m_ref)')).toEqual({
      label: 'Konventioneller Wägewert',
      symbol: 'm_ref',
    })
    expect(
      methodVariable('Pressão de vapor no ponto de orvalho (e_w(t_d))'),
    ).toEqual({
      label: 'Pressão de vapor no ponto de orvalho',
      symbol: 'e_w(t_d)',
    })
  })

  it('keeps a label without a symbol whole', () => {
    expect(methodVariable('Umidade relativa (%)')).toEqual({
      label: 'Umidade relativa (%)',
      symbol: null,
    })
    expect(
      methodVariable('Desvio-padrão experimental (repetibilidade)'),
    ).toEqual({
      label: 'Desvio-padrão experimental (repetibilidade)',
      symbol: null,
    })
    expect(methodVariable('Volume a 20 °C (V₀)').symbol).toBe('V₀')
  })
})

describe('methodVariableGlossary', () => {
  const glossary = methodVariableGlossary(METHOD)

  it('names inputs, table columns, formulas and model quantities by their label', () => {
    expect(glossary.get('resolucao')).toEqual({
      label: 'Auflösung',
      symbol: 'd',
    })
    expect(glossary.get('pontos_m_ref')?.symbol).toBe('m_ref')
    expect(glossary.get('pontos_leitura')?.label).toBe('Anzeige')
    expect(glossary.get('incerteza_padrao')?.label).toBe('Standardunsicherheit')
    expect(glossary.get('u_repetibilidade')?.label).toBe('Standardunsicherheit')
    expect(glossary.get('leitura_ref')?.label).toBe('Anzeige')
  })

  it('never shows a key in a rendered expression it can name', () => {
    const parts = expressionParts(
      'sqrt(u_repetibilidade^2 + (resolucao / sqrt(12))^2) * incerteza_padrao',
      glossary,
    )
    const rendered = parts
      .map((part) =>
        part.kind === 'text'
          ? part.text
          : (part.variable.symbol ?? part.variable.label),
      )
      .join('')
    expect(rendered).toBe(
      'sqrt(Standardunsicherheit^2 + (d / sqrt(12))^2) · Standardunsicherheit',
    )
    expect(rendered).not.toMatch(/incerteza_padrao|u_repetibilidade|resolucao/)
  })

  it('lists the symbols an expression uses, for its legend', () => {
    expect(
      expressionSymbols('erro - pontos_m_ref', glossary).map(
        (variable) => variable.symbol,
      ),
    ).toEqual(['E', 'm_ref'])
  })

  it('names the keys a template text cites, and leaves short words alone', () => {
    const rendered = textParts(
      'Hier ist pontos_leitura eine Einzelablesung (u_repetibilidade); d bleibt.',
      methodVariableGlossary({
        ...METHOD,
        dataFields: [
          ...METHOD.dataFields,
          { key: 'd', label: 'D', type: 'number' },
        ],
      }),
    )
      .map((part) =>
        part.kind === 'text'
          ? part.text
          : (part.variable.symbol ?? part.variable.label),
      )
      .join('')
    expect(rendered).toBe(
      'Hier ist Anzeige eine Einzelablesung (Standardunsicherheit); d bleibt.',
    )
  })
})
