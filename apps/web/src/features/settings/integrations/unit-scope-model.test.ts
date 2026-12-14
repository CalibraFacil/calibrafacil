import { describe, expect, it } from 'vitest'
import { buildIntegrationSummary } from '@calibra-facil/contracts/fixtures'

import {
  companyCheckUnavailableNote,
  companyCheckWarning,
  findScopeConflict,
  parseUnitScopeValue,
  unitScopeValue,
} from './unit-scope-model'

const units = [
  { unitId: 1, unitName: 'Matriz' },
  { unitId: 2, unitName: 'Filial Sul' },
]

describe('unit scope values', () => {
  it('round-trips all units and a unit of the lab, and refuses a foreign one', () => {
    expect(parseUnitScopeValue(unitScopeValue(null), units)).toBeNull()
    expect(parseUnitScopeValue(unitScopeValue(2), units)).toBe(2)
    expect(parseUnitScopeValue('99', units)).toBeUndefined()
    expect(parseUnitScopeValue(null, units)).toBeUndefined()
  })
})

describe('findScopeConflict', () => {
  const omieMatriz = buildIntegrationSummary({
    id: 'omie-1',
    provider: 'omie',
    name: 'Omie',
    unitId: 1,
    unitName: 'Matriz',
  })

  it('an all-units integration overlaps every unit', () => {
    expect(findScopeConflict([omieMatriz], null, null)?.id).toBe('omie-1')
  })

  it('another unit is free; the same unit is taken', () => {
    expect(findScopeConflict([omieMatriz], 2, null)).toBeNull()
    expect(findScopeConflict([omieMatriz], 1, null)?.id).toBe('omie-1')
  })

  it('ignores the integration itself and disabled ones', () => {
    expect(findScopeConflict([omieMatriz], 1, 'omie-1')).toBeNull()
    expect(
      findScopeConflict([{ ...omieMatriz, status: 'DISABLED' }], 1, null),
    ).toBeNull()
  })
})

describe('company check messages', () => {
  it('names the units whose CNPJ differs from the account', () => {
    const warning = companyCheckWarning({
      status: 'mismatch',
      accountCnpj: '11222333000181',
      units: [
        {
          unitId: 1,
          unitName: 'Matriz',
          cnpj: '11222333000181',
          matches: true,
        },
        {
          unitId: 2,
          unitName: 'Filial Sul',
          cnpj: '44555666000105',
          matches: false,
        },
      ],
    })
    expect(warning).toContain('11.222.333/0001-81')
    expect(warning).toContain('Filial Sul (44.555.666/0001-05)')
    expect(warning).not.toContain('Matriz')
  })

  it('says nothing when the CNPJs match', () => {
    expect(
      companyCheckWarning({ status: 'match', accountCnpj: null, units: [] }),
    ).toBeNull()
  })

  it('asks to check by hand when the ERP hides its CNPJ and the units differ', () => {
    const check = {
      status: 'unavailable' as const,
      accountCnpj: null,
      units: [
        {
          unitId: 1,
          unitName: 'Matriz',
          cnpj: '11222333000181',
          matches: null,
        },
        { unitId: 2, unitName: 'Sul', cnpj: '44555666000105', matches: null },
      ],
    }
    expect(companyCheckUnavailableNote(check)).toContain('CNPJs diferentes')
    expect(
      companyCheckUnavailableNote({ ...check, units: check.units.slice(0, 1) }),
    ).toBeNull()
  })
})
