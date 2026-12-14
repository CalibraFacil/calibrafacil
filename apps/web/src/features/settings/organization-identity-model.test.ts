import { describe, expect, it } from 'vitest'

import type { OrganizationProfileResponse } from '@calibra-facil/contracts'

import {
  buildLabIdentityPayload,
  createLabIdentityDraft,
  labIdentityDirty,
  mergeProfilePayload,
  regionDefaults,
  timeZoneFitsCountry,
} from './organization-identity-model'
import { newIdentifierDraft } from '@/shared/country/identifiers-model'

import { withModuleToggled, countryModuleRows } from './modules/modules-model'

function profile(
  overrides: Partial<OrganizationProfileResponse> = {},
): OrganizationProfileResponse {
  return {
    cnpj: null,
    accreditationNumber: null,
    accreditationBodyCode: null,
    accreditationBody: null,
    accreditationActive: false,
    accreditationValidFrom: null,
    accreditationValidUntil: null,
    permissionariaAuthorizationNumber: null,
    permissionariaAuthorizationState: null,
    street: null,
    number: null,
    complement: null,
    neighbourhood: null,
    city: null,
    state: null,
    cep: null,
    phone: null,
    email: null,
    website: null,
    technicalManagerName: null,
    technicalManagerTitle: null,
    ...overrides,
  }
}

describe('lab identity draft', () => {
  it('keeps a Brazilian lab exactly as today: CNPJ and address from the old columns', () => {
    const draft = createLabIdentityDraft(
      { cnpj: '11222333000181', city: 'Curitiba', state: 'PR' },
      null,
    )
    expect(draft.country).toBeNull()
    expect(draft.identifiers).toHaveLength(1)
    expect(draft.identifiers[0]?.scheme).toBe('BR_CNPJ')
    expect(draft.address.subdivision).toBe('BR-PR')
    expect(labIdentityDirty(draft, draft)).toBe(false)
  })

  it('saves nothing new for an untouched Brazilian lab', () => {
    const draft = createLabIdentityDraft(
      { cnpj: '11222333000181', street: 'Rua Exemplo' },
      profile({ country: 'BR', cnpj: '11222333000181', street: 'Rua Exemplo' }),
    )
    const result = buildLabIdentityPayload(draft, draft)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.payload.identifiers).toBeUndefined()
    expect(result.payload.country).toBeUndefined()
    expect(result.payload.street).toBe('Rua Exemplo')
  })

  it('confirms a changed country and sends the new identifiers', () => {
    const baseline = createLabIdentityDraft({}, profile({ country: 'BR' }))
    const draft = {
      ...baseline,
      country: 'FR',
      identifiers: [newIdentifierDraft('FR_SIREN', '732829320', true)],
    }
    const result = buildLabIdentityPayload(draft, baseline)
    expect(result).toMatchObject({
      ok: true,
      payload: {
        country: 'FR',
        confirmCountry: true,
        identifiers: [
          { scheme: 'FR_SIREN', value: '732829320', isPrimary: true },
        ],
      },
    })
  })

  it('refuses to save a blocking identifier outside Brazil', () => {
    const baseline = createLabIdentityDraft({}, profile({ country: 'DE' }))
    const draft = {
      ...baseline,
      identifiers: [newIdentifierDraft('EU_VAT', 'DE136695977', true)],
    }
    expect(buildLabIdentityPayload(draft, baseline).ok).toBe(false)
  })

  it('lets the identity payload replace the old CNPJ and address keys', () => {
    expect(
      mergeProfilePayload(
        { cnpj: '1', street: 'old', phone: '9' },
        { street: 'new', identifiers: [] },
      ),
    ).toEqual({ cnpj: undefined, street: 'new', phone: '9', identifiers: [] })
  })
})

describe('regional defaults', () => {
  it('reads the country profile', () => {
    expect(regionDefaults('US')).toMatchObject({
      currency: 'USD',
      paper: 'Letter',
      timeZone: 'America/New_York',
    })
    expect(regionDefaults(null).currency).toBe('BRL')
  })

  it('checks whether a time zone belongs to the country', () => {
    expect(timeZoneFitsCountry('Europe/Paris', 'FR')).toBe(true)
    expect(timeZoneFitsCountry('America/Sao_Paulo', 'FR')).toBe(false)
  })
})

describe('modules', () => {
  it('shows every Brazilian module as available in Brazil', () => {
    expect(countryModuleRows('BR', []).every((row) => row.enabled)).toBe(true)
  })

  it('hides them in France unless the lab turned one on', () => {
    const rows = countryModuleRows('FR', ['nfse'])
    expect(rows.find((row) => row.module === 'nfse')).toEqual({
      module: 'nfse',
      availableInCountry: false,
      enabled: true,
    })
    expect(rows.find((row) => row.module === 'brazilianErp')?.enabled).toBe(
      false,
    )
  })

  it('toggles a module in registry order', () => {
    expect(withModuleToggled(['inmetro'], 'nfse', true)).toEqual([
      'nfse',
      'inmetro',
    ])
    expect(withModuleToggled(['nfse', 'inmetro'], 'nfse', false)).toEqual([
      'inmetro',
    ])
  })
})
