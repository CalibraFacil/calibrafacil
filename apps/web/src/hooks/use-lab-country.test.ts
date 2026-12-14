import { describe, expect, it } from 'vitest'

import {
  hiddenCountryModules,
  labUsesAllModules,
  readOrganizationCountry,
} from './use-lab-country'

describe('readOrganizationCountry', () => {
  it('reads the country fields the session exposes', () => {
    expect(
      readOrganizationCountry({
        country: 'fr',
        countryConfirmed: false,
        enabledModules: ['nfse', 'unknown'],
      }),
    ).toEqual({
      country: 'FR',
      countryConfirmed: false,
      enabledModules: ['nfse'],
    })
  })

  it('treats a laboratory without the fields as Brazilian and confirmed', () => {
    expect(readOrganizationCountry({ id: 'lab-1' })).toEqual({
      country: null,
      countryConfirmed: true,
      enabledModules: null,
    })
    expect(readOrganizationCountry(null).country).toBeNull()
  })
})

describe('hiddenCountryModules', () => {
  it('hides nothing for a Brazilian laboratory or one without a country', () => {
    expect(hiddenCountryModules('BR', null)).toEqual([])
    expect(hiddenCountryModules(null, null)).toEqual([])
    expect(labUsesAllModules(null)).toBe(true)
  })

  it('hides every Brazilian module in France unless turned on', () => {
    expect(hiddenCountryModules('FR', null)).toEqual([
      'nfse',
      'icpBrasil',
      'inmetro',
      'brazilianErp',
    ])
    expect(hiddenCountryModules('FR', ['nfse', 'inmetro'])).toEqual([
      'icpBrasil',
      'brazilianErp',
    ])
  })
})
