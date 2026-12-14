import { describe, expect, it } from 'vitest'

import { shouldAskToConfirmCountry } from './country-confirmation'

const inferred = { id: 'lab-1', country: 'CA', countryConfirmed: false }

describe('shouldAskToConfirmCountry', () => {
  it('asks an administrator to confirm an inferred country', () => {
    expect(
      shouldAskToConfirmCountry({
        organization: inferred,
        isLabManager: true,
        desktop: false,
        dismissed: false,
      }),
    ).toBe(true)
  })

  it('never asks a technician, the desktop app, or after "later"', () => {
    const base = {
      organization: inferred,
      isLabManager: true,
      desktop: false,
      dismissed: false,
    }
    expect(shouldAskToConfirmCountry({ ...base, isLabManager: false })).toBe(
      false,
    )
    expect(shouldAskToConfirmCountry({ ...base, desktop: true })).toBe(false)
    expect(shouldAskToConfirmCountry({ ...base, dismissed: true })).toBe(false)
  })

  it('does not ask once the country is confirmed or when the session has no country', () => {
    const base = { isLabManager: true, desktop: false, dismissed: false }
    expect(
      shouldAskToConfirmCountry({
        ...base,
        organization: { ...inferred, countryConfirmed: true },
      }),
    ).toBe(false)
    expect(
      shouldAskToConfirmCountry({ ...base, organization: { id: 'lab-1' } }),
    ).toBe(false)
  })
})
