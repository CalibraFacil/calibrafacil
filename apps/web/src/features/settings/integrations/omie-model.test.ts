import { describe, expect, it } from 'vitest'
import { buildIntegrationSummary } from '@calibra-facil/contracts/fixtures'
import { normalizeOmieConnectionConfig } from '@calibra-facil/shared'

import {
  getOmieConfig,
  getOmieSetupSteps,
  parseOmieCredentialsDraft,
} from './omie-model'

describe('parseOmieCredentialsDraft', () => {
  it('trims both values', () => {
    expect(
      parseOmieCredentialsDraft({
        appKey: ' 3812345678901 ',
        appSecret: '\tc0ffee5ecret\n',
      }),
    ).toEqual({
      ok: true,
      value: { appKey: '3812345678901', appSecret: 'c0ffee5ecret' },
    })
  })

  it.each([
    [{ appKey: '', appSecret: 'secret-123' }, /Informe/],
    [{ appKey: '38123 45678', appSecret: 'secret-123' }, /espaços/],
    [{ appKey: '123', appSecret: 'secret-123' }, /curtos/],
  ])('refuses %o', (draft, message) => {
    const parsed = parseOmieCredentialsDraft(draft)
    expect(parsed.ok).toBe(false)
    if (!parsed.ok) expect(parsed.error).toMatch(message)
  })
})

describe('getOmieConfig', () => {
  it('returns the Omie config only for an Omie connection', () => {
    const omie = buildIntegrationSummary({
      provider: 'omie',
      connection: {
        id: 'c',
        credentialType: 'bearer',
        config: normalizeOmieConnectionConfig({ appKeyLast4: '8901' }),
      },
    })
    expect(getOmieConfig(omie)?.appKeyLast4).toBe('8901')
    expect(getOmieConfig(buildIntegrationSummary())).toBeNull()
  })
})

describe('getOmieSetupSteps', () => {
  it('lists what is still missing', () => {
    const integration = buildIntegrationSummary({ provider: 'omie' })
    const steps = getOmieSetupSteps(
      integration,
      normalizeOmieConnectionConfig({}),
    )
    expect(steps.map((step) => [step.key, step.done])).toEqual([
      ['connected', true],
      ['category', false],
      // The fixture has one customer without a link.
      ['customers', false],
      ['polling', true],
    ])
  })
})
