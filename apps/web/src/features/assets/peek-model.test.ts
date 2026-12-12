import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { assetPeekNextStep } from './peek-model'

describe('instrument peek model', () => {
  it('offers "Nova calibração" to a role that creates calibrations', () => {
    expect(assetPeekNextStep(roleCan('operator'))).toEqual({
      actionLabel: 'Nova calibração',
    })
  })

  it('gives a member no button, and says why', () => {
    expect(assetPeekNextStep(roleCan('member'))).toEqual({
      blockedReason: 'Seu papel não permite criar calibrações.',
    })
  })
})
