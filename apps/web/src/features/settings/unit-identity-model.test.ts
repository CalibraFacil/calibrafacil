import { describe, expect, it } from 'vitest'

import { newIdentifierDraft } from '@/shared/country/identifiers-model'

import type { OrganizationUnit } from './types'
import {
  buildUnitIdentityPayload,
  createUnitIdentityDraft,
  unitEffectiveCountry,
  unitIdentityDirty,
} from './unit-identity-model'

function unit(overrides: Partial<OrganizationUnit> = {}): OrganizationUnit {
  return {
    id: 7,
    name: 'Filial Lyon',
    slug: 'lyon',
    status: 'ACTIVE',
    isDefault: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    archivedAt: null,
    legalName: null,
    street: null,
    number: null,
    complement: null,
    city: null,
    country: null,
    postalCode: null,
    subdivision: null,
    locality: null,
    cityCode: null,
    unitDetail: null,
    identifiers: [],
    ...overrides,
  }
}

describe('unit identity', () => {
  it('follows the laboratory country by default', () => {
    const draft = createUnitIdentityDraft(unit(), 'FR')
    expect(draft.override).toBe(false)
    expect(unitEffectiveCountry(draft, 'FR')).toBe('FR')
    expect(draft.identifiers.map((row) => row.scheme)).toEqual(['FR_SIRET'])
  })

  it('reads a Brazilian branch CNPJ from its identifiers', () => {
    const draft = createUnitIdentityDraft(
      unit({
        identifiers: [
          {
            id: 3,
            scheme: 'BR_CNPJ',
            value: '11222333000181',
            display: '11.222.333/0001-81',
            issuingCountry: 'BR',
            isPrimary: true,
            validationState: 'valid',
            verification: null,
          },
        ],
      }),
      null,
    )
    expect(draft.identifiers[0]).toMatchObject({
      scheme: 'BR_CNPJ',
      value: '11.222.333/0001-81',
    })
  })

  it('sends the SIRET of a French site', () => {
    const baseline = createUnitIdentityDraft(unit(), 'FR')
    const draft = {
      ...baseline,
      identifiers: [newIdentifierDraft('FR_SIRET', '732 829 320 00074', true)],
    }
    expect(unitIdentityDirty(draft, baseline)).toBe(true)
    expect(buildUnitIdentityPayload(draft, baseline, 'FR')).toEqual({
      ok: true,
      calibratingBody: {
        identifiers: [
          { scheme: 'FR_SIRET', value: '73282932000074', isPrimary: true },
        ],
      },
    })
  })

  it('writes the country override and clears it again', () => {
    const baseline = createUnitIdentityDraft(unit(), 'BR')
    const abroad = { ...baseline, override: true, country: 'PT' }
    const result = buildUnitIdentityPayload(abroad, baseline, 'BR')
    expect(result.ok && result.calibratingBody.country).toBe('PT')

    const saved = createUnitIdentityDraft(unit({ country: 'PT' }), 'BR')
    expect(saved.override).toBe(true)
    const back = { ...saved, override: false, country: null }
    const cleared = buildUnitIdentityPayload(back, saved, 'BR')
    expect(cleared.ok && cleared.calibratingBody.country).toBeNull()
  })

  it('refuses an invalid branch CNPJ, which the API would refuse too', () => {
    const baseline = createUnitIdentityDraft(unit(), 'BR')
    const draft = {
      ...baseline,
      identifiers: [newIdentifierDraft('BR_CNPJ', '11222333000182', true)],
    }
    expect(buildUnitIdentityPayload(draft, baseline, 'BR').ok).toBe(false)
  })
})
