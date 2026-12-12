import { describe, expect, it } from 'vitest'

import type { ReviewMethodColumn } from '@/features/jobs/detail-model'

import { reviewColumnShortLabel, trailingSymbol } from './review-column-label'

function column(label: string, phase?: string): ReviewMethodColumn {
  return { key: 'k', label, type: 'number', phase }
}

describe('trailingSymbol', () => {
  it('reads the symbol a label ends with, nested parentheses included', () => {
    expect(trailingSymbol('Massa convencional dos padrões (m_ref)')).toBe(
      'm_ref',
    )
    expect(trailingSymbol('Incerteza de empuxo do ar (u(δm_B))')).toBe(
      'u(δm_B)',
    )
    expect(
      trailingSymbol('Maior diferença de excentricidade (|ΔI_ecc|max)'),
    ).toBe('|ΔI_ecc|max')
  })

  it('is null without a trailing group, or when the group is the whole label', () => {
    expect(trailingSymbol('Fator k do certificado do padrão')).toBeNull()
    expect(trailingSymbol('(m_ref)')).toBeNull()
    expect(trailingSymbol('Carga (L) aplicada')).toBeNull()
  })
})

describe('reviewColumnShortLabel', () => {
  it('shows the symbol, the replicate, or the label itself', () => {
    expect(
      reviewColumnShortLabel(column('Indicação no ensaio de erro (I)')),
    ).toBe('I')
    expect(reviewColumnShortLabel(column('Repetibilidade — leitura 3'))).toBe(
      'Leitura 3',
    )
    expect(
      reviewColumnShortLabel(column('Fator k do certificado do padrão')),
    ).toBe('Fator k do certificado do padrão')
  })

  it('keeps the phase a flat table needs to stay unambiguous', () => {
    expect(reviewColumnShortLabel(column('Leitura (L)', 'before'))).toBe(
      'Antes do ajuste · L',
    )
    // A label that already names the phase passes through.
    expect(reviewColumnShortLabel(column('Leitura antes (L)', 'before'))).toBe(
      'L',
    )
  })

  it('writes a worded label in sentence case and leaves symbols alone', () => {
    expect(reviewColumnShortLabel(column('valor convencional'))).toBe(
      'Valor convencional',
    )
    expect(reviewColumnShortLabel(column('u_drift'))).toBe('u_drift')
    expect(reviewColumnShortLabel(column('Massa (m_ref)'))).toBe('m_ref')
  })
})
