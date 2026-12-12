import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { customerPeekNextStep } from './peek-model'

describe('customer peek model', () => {
  it('offers "Nova OS" to every role that opens service orders, a member included', () => {
    // A member holds `service_order.create` (the front desk often is one).
    expect(customerPeekNextStep(roleCan('member'))).toEqual({
      actionLabel: 'Nova OS',
    })
    expect(customerPeekNextStep(roleCan('operator')).actionLabel).toBe(
      'Nova OS',
    )
  })

  it('gives a role without it no button, and says why', () => {
    expect(customerPeekNextStep(roleCan('technician'))).toEqual({
      blockedReason: 'Seu papel não permite abrir ordens de serviço.',
    })
  })
})
