import { describe, expect, it } from 'vitest'

import { emptyLimitForm, evaluateLimitForm } from './environment-form'

describe('evaluateLimitForm', () => {
  it('lets a new exception save only once its equipment type is chosen', () => {
    const withLimit = { ...emptyLimitForm, temperatureMin: '18' }

    const noType = evaluateLimitForm(withLimit, 'override', false)
    expect(noType.missingType).toBe(true)
    expect(noType.blocked).toBe(true)

    const withType = evaluateLimitForm(
      { ...withLimit, assetTypeId: 7 },
      'override',
      false,
    )
    expect(withType.blocked).toBe(false)
  })

  it('does not ask for a type when editing an existing exception', () => {
    const result = evaluateLimitForm(
      { ...emptyLimitForm, assetTypeId: 7, humidityMax: '70' },
      'override',
      true,
    )
    expect(result.missingType).toBe(false)
    expect(result.blocked).toBe(false)
  })

  it('allows saving an all-blank default (it clears the limits) and says so', () => {
    const result = evaluateLimitForm(emptyLimitForm, 'default', true)
    expect(result.clearsDefault).toBe(true)
    expect(result.blocked).toBe(false)
  })

  it('refuses an all-blank exception: removing it is how it goes back to the default', () => {
    const result = evaluateLimitForm(
      { ...emptyLimitForm, assetTypeId: 7 },
      'override',
      false,
    )
    expect(result.emptyOverride).toBe(true)
    expect(result.clearsDefault).toBe(false)
    expect(result.blocked).toBe(true)
  })

  it('blocks an inverted range with an inline message', () => {
    const result = evaluateLimitForm(
      { ...emptyLimitForm, temperatureMin: '30', temperatureMax: '20' },
      'default',
      false,
    )
    expect(result.errors.temperature).toBe(
      'O mínimo não pode ser maior que o máximo.',
    )
    expect(result.blocked).toBe(true)
  })
})
