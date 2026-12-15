import { describe, expect, it } from 'vitest'

import {
  authorizationFormFrom,
  changeAuthorizationKind,
  emptyAuthorizationForm,
  parseAuthorizationForm,
  splitList,
} from './legal-metrology-form'

describe('authorization form', () => {
  it('starts a kind with its authority and what it allows', () => {
    expect(emptyAuthorizationForm('DE_INSTANDSETZER')).toMatchObject({
      authority: 'Eichbehörde des Landes',
      capabilities: ['repair', 'seal'],
    })
    expect(
      emptyAuthorizationForm('MX_UNIDAD_VERIFICACION').capabilities,
    ).toEqual(['verify', 'seal'])
  })

  it('switching kind replaces a default authority but keeps a typed one', () => {
    const form = emptyAuthorizationForm('DE_INSTANDSETZER')
    expect(changeAuthorizationKind(form, 'OTHER').authority).toBe('')
    const typed = { ...form, authority: 'Landesamt für Mess- und Eichwesen' }
    expect(changeAuthorizationKind(typed, 'OTHER').authority).toBe(
      'Landesamt für Mess- und Eichwesen',
    )
  })

  it('switching to a kind without region clears it', () => {
    const form = { ...emptyAuthorizationForm('US_RSA'), region: 'US-CA' }
    expect(changeAuthorizationKind(form, 'CA_ASP').region).toBe('')
  })

  it('splits lists on lines, commas and semicolons, without repeats', () => {
    expect(splitList('H-001, H-002\nH-003; H-001\n\n')).toEqual([
      'H-001',
      'H-002',
      'H-003',
    ])
  })

  it('builds the payload for a US registered service agency', () => {
    const result = parseAuthorizationForm({
      ...emptyAuthorizationForm('US_RSA'),
      authority: 'CDFA Division of Measurement Standards',
      number: 'RSA-12345',
      region: 'US-CA',
      instrumentCategories: 'Scales, Vehicle scales',
      validFrom: '2026-07-01',
      validUntil: '2027-06-30',
      sealIdentifiers: 'S-100\nS-101',
    })
    expect(result).toEqual({
      ok: true,
      payload: {
        kind: 'US_RSA',
        unitId: null,
        authority: 'CDFA Division of Measurement Standards',
        number: 'RSA-12345',
        region: 'US-CA',
        instrumentCategories: ['Scales', 'Vehicle scales'],
        capabilities: ['repair', 'seal'],
        validFrom: '2026-07-01',
        validUntil: '2027-06-30',
        sealIdentifiers: ['S-100', 'S-101'],
        markSupply: {},
        notes: null,
      },
    })
  })

  it('refuses a missing number, no capability and an end before the start', () => {
    const result = parseAuthorizationForm({
      ...emptyAuthorizationForm('CA_ASP'),
      capabilities: [],
      validFrom: '2027-01-02',
      validUntil: '2027-01-01',
    })
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors).sort()).toEqual([
      'capabilities',
      'number',
      'validUntil',
    ])
  })

  it('reads a stored row back', () => {
    const form = authorizationFormFrom({
      id: 3,
      unitId: null,
      kind: 'BR_PERMISSIONARIA',
      authority: 'Inmetro',
      number: '0123',
      region: 'BR-RS',
      instrumentCategories: [],
      capabilities: ['repair', 'seal', 'unknown'],
      validFrom: null,
      validUntil: '2027-03-01',
      sealIdentifiers: [],
      markSupply: { BR_REPAIR_MARK: 'approved_supplier' },
      notes: null,
      updatedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(form).toMatchObject({
      kind: 'BR_PERMISSIONARIA',
      region: 'BR-RS',
      capabilities: ['repair', 'seal'],
      validUntil: '2027-03-01',
      markSupply: { BR_REPAIR_MARK: 'approved_supplier' },
    })
  })
})
