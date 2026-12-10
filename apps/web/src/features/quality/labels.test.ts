import { describe, expect, it } from 'vitest'

import { minTextDescription } from './labels'

describe('minTextDescription', () => {
  it('says how many characters are missing, in the singular for one', () => {
    expect(minTextDescription('', 'Base.')).toBe(
      'Base. Escreva ao menos 10 caracteres.',
    )
    expect(minTextDescription('abc', 'Base.')).toBe(
      'Base. Escreva ao menos 10 caracteres (faltam 7).',
    )
    expect(minTextDescription('abcdefghi', 'Base.')).toBe(
      'Base. Escreva ao menos 10 caracteres (falta 1).',
    )
  })

  it('goes back to the base text once the minimum is reached', () => {
    expect(minTextDescription('abcdefghij', 'Base.')).toBe('Base.')
    expect(minTextDescription('  x  ', 'Base.', 1)).toBe('Base.')
  })

  it('counts against the given minimum', () => {
    expect(minTextDescription('a'.repeat(29), 'Base.', 30)).toContain('falta 1')
    expect(minTextDescription('a'.repeat(10), 'Base.', 30)).toContain(
      'faltam 20',
    )
  })
})
