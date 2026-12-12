import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { serviceOrderPeekNextStep } from './peek-model'

const opened = {
  status: 'opened' as const,
  evaluations: [],
  quotes: [],
  execution: null,
  deliveredAt: null,
}

describe('service-order peek model', () => {
  it('opens the evaluation for a role that evaluates', () => {
    expect(
      serviceOrderPeekNextStep(opened, roleCan('technician')).actionLabel,
    ).toBe('Abrir avaliação')
  })

  it('gives a member no evaluation button, and says why', () => {
    const next = serviceOrderPeekNextStep(opened, roleCan('member'))
    expect(next.actionLabel).toBeUndefined()
    expect(next.sentence).toContain('Registrar a avaliação técnica')
    expect(next.blockedReason).toBe(
      'Seu papel não permite registrar a avaliação técnica.',
    )
  })
})
