import { describe, expect, it } from 'vitest'

import { newIdentifierDraft } from '@/shared/country/identifiers-model'

import {
  buildOnboardingPayload,
  currencyToSet,
  identifiersAskedFor,
  initialOnboardingCountry,
  modulesNotUsedIn,
  onboardingIdentifiers,
  regionalSummary,
} from './onboarding-model'

describe('initialOnboardingCountry', () => {
  it('keeps a country the laboratory already has', () => {
    expect(
      initialOnboardingCountry({
        organizationCountry: 'CA',
        languages: ['fr-FR'],
      }),
    ).toEqual({ country: 'CA', fromBrowser: false })
  })

  it('preselects the browser region without confirming it', () => {
    expect(
      initialOnboardingCountry({
        organizationCountry: null,
        languages: ['fr-FR', 'en'],
      }),
    ).toEqual({ country: 'FR', fromBrowser: true })
  })

  it('falls back to Brazil', () => {
    expect(
      initialOnboardingCountry({
        organizationCountry: null,
        languages: ['en'],
      }),
    ).toEqual({ country: 'BR', fromBrowser: false })
  })
})

describe('regional summary', () => {
  it('uses the browser time zone when the country has it', () => {
    expect(regionalSummary('CA', 'America/Vancouver').timeZone).toBe(
      'America/Vancouver',
    )
    expect(regionalSummary('FR', 'America/Sao_Paulo').timeZone).toBe(
      'Europe/Paris',
    )
  })

  it('lists what a French laboratory will be asked for and does not use', () => {
    expect(identifiersAskedFor('FR')).toEqual([
      { scheme: 'FR_SIREN', perUnit: false },
      { scheme: 'EU_VAT', perUnit: false },
      { scheme: 'FR_RCS', perUnit: false },
      { scheme: 'FR_SIRET', perUnit: true },
    ])
    expect(modulesNotUsedIn('FR')).toEqual([
      'nfse',
      'icpBrasil',
      'inmetro',
      'brazilianErp',
    ])
    expect(modulesNotUsedIn('BR')).toEqual([])
  })
})

describe('onboarding payload', () => {
  it('saves the country, confirmed, with the time zone and SIREN', () => {
    const result = buildOnboardingPayload({
      country: 'FR',
      timeZone: 'Europe/Paris',
      identifiers: [newIdentifierDraft('FR_SIREN', '732 829 320', true)],
      email: ' labo@exemple.fr ',
      phone: '',
    })
    expect(result).toEqual({
      ok: true,
      body: {
        country: 'FR',
        confirmCountry: true,
        timeZone: 'Europe/Paris',
        identifiers: [
          { scheme: 'FR_SIREN', value: '732829320', isPrimary: true },
        ],
        email: 'labo@exemple.fr',
      },
    })
  })

  it('keeps a Brazilian laboratory’s CNPJ as before', () => {
    expect(onboardingIdentifiers('BR', '11222333000181')).toMatchObject([
      { scheme: 'BR_CNPJ', value: '11222333000181' },
    ])
    const result = buildOnboardingPayload({
      country: 'BR',
      timeZone: 'America/Sao_Paulo',
      identifiers: [newIdentifierDraft('BR_CNPJ', '11222333000181', true)],
      email: '',
      phone: '(11) 99999-9999',
    })
    expect(result.ok && result.body.identifiers).toEqual([
      { scheme: 'BR_CNPJ', value: '11222333000181', isPrimary: true },
    ])
  })

  it('sets the country currency only when it differs and the country has a profile', () => {
    expect(currencyToSet('FR', 'BRL')).toBe('EUR')
    expect(currencyToSet('BR', 'BRL')).toBeNull()
    expect(currencyToSet('JP', 'BRL')).toBeNull()
  })
})
