import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { standardNextStep } from './peek-model'

const outOfTolerance = {
  status: 'OUT_OF_TOLERANCE' as const,
  daysUntilExpiry: 120,
  isExpired: false,
}

describe('standard peek model', () => {
  it('offers the impact review to a role that updates standards', () => {
    expect(
      standardNextStep(outOfTolerance, roleCan('admin'))?.actionLabel,
    ).toBe('Avaliar impacto e recall')
  })

  it('gives a member no button, and says why', () => {
    expect(standardNextStep(outOfTolerance, roleCan('member'))).toEqual({
      sentence:
        'Próximo: avaliar o impacto nos certificados emitidos com este padrão.',
      blockedReason: 'Seu papel não permite avaliar o impacto de um padrão.',
    })
  })
})
