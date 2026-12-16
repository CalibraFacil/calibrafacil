import { describe, expect, it } from 'vitest'

import {
  authorizationFormFrom,
  changeAuthorizationKind,
  emptyAuthorizationForm,
  parseAuthorizationForm,
  toggleInstrumentCategory,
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

  it('keeps the scope text apart from the instruments it covers', () => {
    const result = parseAuthorizationForm({
      ...emptyAuthorizationForm('BR_PERMISSIONARIA'),
      number: 'PERM-RS-0042',
      region: 'BR-RS',
      scopeDescription: 'Instrumentos de pesagem não automáticos até 300 kg',
    })
    expect(result.ok && result.payload).toMatchObject({
      instrumentCategories: [],
      scopeDescription: 'Instrumentos de pesagem não automáticos até 300 kg',
    })
  })

  it('covers only the instrument types picked, and asks for one when none is', () => {
    const base = {
      ...emptyAuthorizationForm('BR_PERMISSIONARIA'),
      number: 'PERM-RS-0042',
      coverage: 'categories' as const,
    }
    const none = parseAuthorizationForm(base)
    expect(none.ok).toBe(false)
    if (!none.ok)
      expect(Object.keys(none.errors)).toEqual(['instrumentCategories'])
    const picked = toggleInstrumentCategory(
      toggleInstrumentCategory(base, 'nawi', true),
      'nawi',
      true,
    )
    const result = parseAuthorizationForm(picked)
    expect(result.ok && result.payload.instrumentCategories).toEqual(['nawi'])
    expect(
      toggleInstrumentCategory(picked, 'nawi', false).instrumentCategories,
    ).toEqual([])
  })

  it('builds the payload for a US registered service agency', () => {
    const result = parseAuthorizationForm({
      ...emptyAuthorizationForm('US_RSA'),
      authority: 'CDFA Division of Measurement Standards',
      number: 'RSA-12345',
      region: 'US-CA',
      coverage: 'categories',
      instrumentCategories: ['nawi'],
      scopeDescription: 'Scales, vehicle scales',
      validFrom: '2026-07-01',
      validUntil: '2027-06-30',
    })
    expect(result).toEqual({
      ok: true,
      payload: {
        kind: 'US_RSA',
        unitId: null,
        authority: 'CDFA Division of Measurement Standards',
        number: 'RSA-12345',
        region: 'US-CA',
        instrumentCategories: ['nawi'],
        scopeDescription: 'Scales, vehicle scales',
        capabilities: ['repair', 'seal'],
        validFrom: '2026-07-01',
        validUntil: '2027-06-30',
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
      instrumentCategories: ['weights'],
      scopeDescription: 'Pesos de classe M1',
      capabilities: ['repair', 'seal', 'unknown'],
      validFrom: null,
      validUntil: '2027-03-01',
      markSupply: { BR_REPAIR_MARK: 'approved_supplier' },
      notes: null,
      updatedAt: '2026-12-14T00:00:00.000Z',
    })
    expect(form).toMatchObject({
      kind: 'BR_PERMISSIONARIA',
      region: 'BR-RS',
      coverage: 'categories',
      instrumentCategories: ['weights'],
      scopeDescription: 'Pesos de classe M1',
      capabilities: ['repair', 'seal'],
      validUntil: '2027-03-01',
      markSupply: { BR_REPAIR_MARK: 'approved_supplier' },
    })
  })
})
