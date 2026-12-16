import { describe, expect, it } from 'vitest'

import {
  EMPTY_ADDRESS_DRAFT,
  addressDraftFromRecord,
  customerAddressPayload,
  organizationAddressPayload,
  postalAddressFromDraft,
  postalCodeWarning,
  removedAddressFields,
} from './address-model'

describe('addressDraftFromRecord', () => {
  it('reads the postal columns', () => {
    expect(
      addressDraftFromRecord({
        postalCode: '80010-000',
        street: 'Rua Exemplo',
        number: '123',
        locality: 'Centro',
        city: 'Curitiba',
        subdivision: 'BR-PR',
      }),
    ).toMatchObject({
      postalCode: '80010-000',
      street: 'Rua Exemplo',
      locality: 'Centro',
      subdivision: 'BR-PR',
    })
  })

  it('reads the unit detail into the unit field', () => {
    expect(addressDraftFromRecord({ unitDetail: 'Apt 4' }).unit).toBe('Apt 4')
  })

  it('is empty without a record', () => {
    expect(addressDraftFromRecord(null)).toEqual(EMPTY_ADDRESS_DRAFT)
  })
})

describe('postal addresses by country', () => {
  it('keeps only the fields the country uses', () => {
    const draft = {
      ...EMPTY_ADDRESS_DRAFT,
      street: '12 rue des Acacias',
      locality: 'Centro',
      postalCode: '69003',
      city: 'Lyon',
      subdivision: 'BR-PR',
    }
    expect(postalAddressFromDraft(draft, 'DE')).toEqual({
      country: 'DE',
      street: '12 rue des Acacias',
      postalCode: '69003',
      city: 'Lyon',
    })
  })

  it('normalizes the postal code', () => {
    expect(
      postalAddressFromDraft(
        {
          ...EMPTY_ADDRESS_DRAFT,
          postalCode: '627011234',
          subdivision: 'US-IL',
        },
        'US',
      ),
    ).toMatchObject({ postalCode: '62701-1234', subdivision: 'US-IL' })
  })

  it('warns on a postal code that does not match the country', () => {
    expect(
      postalCodeWarning({ ...EMPTY_ADDRESS_DRAFT, postalCode: 'ABC' }, 'DE'),
    ).toBe(true)
    expect(
      postalCodeWarning({ ...EMPTY_ADDRESS_DRAFT, postalCode: '38116' }, 'DE'),
    ).toBe(false)
  })

  it('lists what a country switch would drop', () => {
    const draft = {
      ...EMPTY_ADDRESS_DRAFT,
      street: 'Rua Exemplo',
      locality: 'Centro',
      subdivision: 'BR-PR',
    }
    expect(removedAddressFields(draft, 'DE')).toEqual([
      { key: 'locality', value: 'Centro' },
      { key: 'subdivision', value: 'BR-PR' },
    ])
    expect(removedAddressFields(draft, 'BR')).toEqual([])
  })
})

describe('payloads', () => {
  it('writes the postal keys', () => {
    const draft = {
      ...EMPTY_ADDRESS_DRAFT,
      postalCode: '80010000',
      street: 'Rua Exemplo',
      locality: 'Centro',
      city: 'Curitiba',
      subdivision: 'BR-PR',
      cityCode: '4106902',
    }
    expect(
      organizationAddressPayload(draft, 'BR', EMPTY_ADDRESS_DRAFT, 'BR'),
    ).toEqual({
      street: 'Rua Exemplo',
      city: 'Curitiba',
      postalCode: '80010-000',
      subdivision: 'BR-PR',
      locality: 'Centro',
      cityCode: '4106902',
    })
  })

  it('clears a field that had a value and was emptied', () => {
    const before = { ...EMPTY_ADDRESS_DRAFT, complement: 'Sala 4' }
    expect(
      organizationAddressPayload(EMPTY_ADDRESS_DRAFT, 'BR', before, 'BR'),
    ).toEqual({ complement: '' })
  })

  it('sends no customer address when every field is empty', () => {
    expect(customerAddressPayload(EMPTY_ADDRESS_DRAFT, 'US')).toBeUndefined()
  })

  it('sends a customer address on the postal keys', () => {
    expect(
      customerAddressPayload(
        {
          ...EMPTY_ADDRESS_DRAFT,
          street: '1234 Main St',
          city: 'Springfield',
          subdivision: 'US-IL',
          postalCode: '62701',
        },
        'US',
      ),
    ).toEqual({
      country: 'US',
      street: '1234 Main St',
      city: 'Springfield',
      subdivision: 'US-IL',
      postalCode: '62701',
    })
  })
})
