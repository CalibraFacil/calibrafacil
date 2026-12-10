import { describe, expect, it } from 'vitest'

import { describeStandardValidity } from './validity'

describe('describeStandardValidity', () => {
  it('is critical and counts the days once the certificate expired', () => {
    expect(describeStandardValidity(-3, true)).toEqual({
      tone: 'critical',
      label: 'Vencido há 3 dias',
      needsAttention: true,
    })
    expect(describeStandardValidity(-1, true).label).toBe('Vencido há 1 dia')
  })

  it('warns on the last valid day and inside the 30-day window', () => {
    expect(describeStandardValidity(0, false)).toMatchObject({
      tone: 'warning',
      label: 'Vence hoje',
    })
    expect(describeStandardValidity(12, false)).toMatchObject({
      tone: 'warning',
      label: 'Vence em 12 dias',
      needsAttention: true,
    })
    expect(describeStandardValidity(30, false).needsAttention).toBe(true)
  })

  it('stays quiet while the certificate is comfortably valid', () => {
    expect(describeStandardValidity(31, false)).toEqual({
      tone: 'ok',
      label: 'Válido por 31 dias',
      needsAttention: false,
    })
  })
})
