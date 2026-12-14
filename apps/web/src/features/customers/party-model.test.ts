import { describe, expect, it } from 'vitest'

import { newIdentifierDraft } from '@/shared/country/identifiers-model'

import {
  buildCustomerPartyPayload,
  createCustomerPartyDraft,
  currentIdentifiers,
  removedPartyFields,
  withCountry,
  withIdentifiers,
  withKind,
} from './party-model'

describe('createCustomerPartyDraft', () => {
  it('starts a new customer in the laboratory’s country', () => {
    const draft = createCustomerPartyDraft(null, 'FR')
    expect(draft.country).toBe('FR')
    expect(draft.countrySuggested).toBe(false)
    expect(currentIdentifiers(draft).map((row) => row.scheme)).toEqual([
      'FR_SIREN',
    ])
  })

  it('treats a laboratory without a country as Brazilian', () => {
    expect(createCustomerPartyDraft(null, null).country).toBe('BR')
  })

  it('suggests Brazil for a customer without a country but with a valid CPF', () => {
    const draft = createCustomerPartyDraft(
      { country: null, taxId: '529.982.247-25' },
      'FR',
    )
    expect(draft).toMatchObject({
      country: 'BR',
      countrySuggested: true,
      kind: 'person',
      taxId: '529.982.247-25',
    })
  })

  it('keeps an unknown tax ID of a foreign customer as a generic identifier', () => {
    const draft = createCustomerPartyDraft(
      { country: 'US', taxId: '12-3456789' },
      'BR',
    )
    expect(currentIdentifiers(draft)).toMatchObject([
      { scheme: 'TAX_ID', value: '12-3456789', isPrimary: true },
    ])
  })
})

describe('switching country', () => {
  it('keeps the values of fields that disappear until save', () => {
    const brazilian = {
      ...createCustomerPartyDraft(null, 'BR'),
      taxId: '11.222.333/0001-81',
    }
    const withAddress = {
      ...brazilian,
      address: { ...brazilian.address, locality: 'Centro', city: 'Curitiba' },
    }
    const german = withCountry(withAddress, 'DE')
    expect(removedPartyFields(german)).toEqual([
      { kind: 'taxId', value: '11.222.333/0001-81' },
      { kind: 'address', key: 'locality', value: 'Centro' },
    ])
    const back = withCountry(german, 'BR')
    expect(back.taxId).toBe('11.222.333/0001-81')
    expect(removedPartyFields(back)).toEqual([])
  })

  it('keeps the identifiers typed for each country apart', () => {
    const german = withIdentifiers(
      withCountry(createCustomerPartyDraft(null, 'BR'), 'DE'),
      [newIdentifierDraft('EU_VAT', 'DE136695976', true)],
    )
    const american = withCountry(german, 'US')
    expect(currentIdentifiers(american).map((row) => row.scheme)).toEqual([
      'US_EIN',
    ])
    expect(removedPartyFields(american)).toMatchObject([
      { kind: 'identifier', scheme: 'EU_VAT', country: 'DE' },
    ])
    expect(buildCustomerPartyPayload(american)).toEqual({
      ok: true,
      payload: { country: 'US' },
    })
  })

  it('swaps the empty primary identifier when the customer type changes', () => {
    const mexican = withCountry(createCustomerPartyDraft(null, 'BR'), 'MX')
    expect(currentIdentifiers(withKind(mexican, 'person'))[0]?.scheme).toBe(
      'MX_RFC',
    )
  })
})

describe('buildCustomerPartyPayload', () => {
  it('clears a removed identifier of a customer that had one', () => {
    const draft = createCustomerPartyDraft(null, 'BR')
    expect(buildCustomerPartyPayload(draft, { hadIdentifiers: true })).toEqual({
      ok: true,
      payload: { country: 'BR', identifiers: [] },
    })
  })
})
