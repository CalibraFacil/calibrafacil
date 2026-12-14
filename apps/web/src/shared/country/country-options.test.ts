import { describe, expect, it } from 'vitest'

import {
  browserCountry,
  countryDisplayName,
  matchesCountryQuery,
  otherCountryOptions,
  supportedCountryOptions,
} from './country-options'

describe('country options', () => {
  it('lists the fifteen supported countries with currency and paper', () => {
    const options = supportedCountryOptions('en')
    expect(options).toHaveLength(15)
    expect(options.find((option) => option.code === 'US')).toMatchObject({
      name: 'United States',
      currency: 'USD',
      paper: 'Letter',
      supported: true,
    })
  })

  it('names countries in the interface language', () => {
    expect(countryDisplayName('DE', 'pt-BR')).toBe('Alemanha')
    expect(countryDisplayName('DE', 'fr-CA')).toBe('Allemagne')
    expect(countryDisplayName('uk', 'en')).toBe('United Kingdom')
    expect(countryDisplayName('', 'en')).toBe('')
  })

  it('offers every other ISO country on the generic profile', () => {
    const others = otherCountryOptions('en')
    expect(others.some((option) => option.code === 'JP')).toBe(true)
    expect(others.some((option) => option.code === 'BR')).toBe(false)
    expect(others.every((option) => !option.supported)).toBe(true)
  })

  it('matches by name without accents or by code', () => {
    const mexico = { code: 'MX', name: 'México' }
    expect(matchesCountryQuery(mexico, 'mexi')).toBe(true)
    expect(matchesCountryQuery(mexico, 'mx')).toBe(true)
    expect(matchesCountryQuery(mexico, 'fra')).toBe(false)
  })
})

describe('browserCountry', () => {
  it('prefers a supported region', () => {
    expect(browserCountry(['ja-JP', 'fr-FR'])).toBe('FR')
  })

  it('falls back to any region, else none', () => {
    expect(browserCountry(['ja-JP'])).toBe('JP')
    expect(browserCountry(['en'])).toBeNull()
    expect(browserCountry(undefined)).toBeNull()
  })
})
