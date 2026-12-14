import { describe, expect, it } from 'vitest'

import {
  addIdentifier,
  addableIdentifierSchemes,
  buildIdentifierSubmission,
  draftsFromIdentifiers,
  evaluateIdentifier,
  identifierLocalName,
  identifierPrintTargets,
  initialIdentifierDrafts,
  neverCollectIdentifiers,
  newIdentifierDraft,
  removeIdentifier,
  setPrimaryIdentifier,
} from './identifiers-model'

const VALID_CNPJ = '11.222.333/0001-81'
const INVALID_CNPJ = '11.222.333/0001-82'

describe('evaluateIdentifier', () => {
  it('passes a valid CNPJ', () => {
    const result = evaluateIdentifier(
      { scheme: 'BR_CNPJ', value: VALID_CNPJ },
      'BR',
    )
    expect(result.state).toBe('valid')
    expect(result.tone).toBe('ok')
    expect(result.blocking).toBe(false)
  })

  it('blocks a CNPJ whose check digit does not match', () => {
    const result = evaluateIdentifier(
      { scheme: 'BR_CNPJ', value: INVALID_CNPJ },
      'BR',
    )
    expect(result.state).toBe('checksum_warning')
    expect(result.blocking).toBe(true)
    expect(result.tone).toBe('critical')
  })

  it('warns, never blocks, on a UK VAT number that fails the check', () => {
    const result = evaluateIdentifier(
      { scheme: 'GB_VAT', value: 'GB 123 4567 89' },
      'GB',
    )
    expect(result.blocking).toBe(false)
    expect(['checksum_warning', 'format_warning', 'valid']).toContain(
      result.state,
    )
  })

  it('marks an EIN as not checked', () => {
    expect(
      evaluateIdentifier({ scheme: 'US_EIN', value: '12-3456789' }, 'US').state,
    ).toBe('unchecked')
  })

  it('prefixes an EU VAT number with the issuing member state', () => {
    const result = evaluateIdentifier(
      { scheme: 'EU_VAT', value: '136695976' },
      'DE',
    )
    expect(result.check?.value).toBe('DE136695976')
  })

  it('shows a lookup-verified value as verified until it is edited', () => {
    const verification = {
      source: 'vies',
      checkedAt: '2026-12-14T10:00:00.000Z',
      result: 'valid' as const,
    }
    const saved = {
      scheme: 'EU_VAT' as const,
      value: 'DE136695976',
      savedValue: 'DE136695976',
      verification,
    }
    expect(evaluateIdentifier(saved, 'DE').state).toBe('verified')
    expect(
      evaluateIdentifier({ ...saved, value: 'DE136695977' }, 'DE').state,
    ).not.toBe('verified')
  })

  it('says nothing about an empty value', () => {
    expect(
      evaluateIdentifier({ scheme: 'FR_SIREN', value: ' ' }, 'FR'),
    ).toEqual({ state: 'empty', tone: 'neutral', blocking: false, check: null })
  })
})

describe('buildIdentifierSubmission', () => {
  it('sends normalized values with exactly one primary', () => {
    const drafts = [
      newIdentifierDraft('FR_SIREN', '732 829 320'),
      newIdentifierDraft('EU_VAT', '44732829320'),
    ]
    const result = buildIdentifierSubmission(drafts, 'FR')
    expect(result).toEqual({
      kind: 'identifiers',
      identifiers: [
        { scheme: 'FR_SIREN', value: '732829320', isPrimary: true },
        { scheme: 'EU_VAT', value: 'FR44732829320', isPrimary: false },
      ],
    })
  })

  it('drops empty rows', () => {
    const result = buildIdentifierSubmission(
      [newIdentifierDraft('US_EIN', ''), newIdentifierDraft('US_UEI', '')],
      'US',
    )
    expect(result).toEqual({ kind: 'identifiers', identifiers: [] })
  })

  it('keeps today’s Brazilian behaviour: a lone invalid CNPJ is saved as typed', () => {
    const result = buildIdentifierSubmission(
      [newIdentifierDraft('BR_CNPJ', INVALID_CNPJ, true)],
      'BR',
    )
    expect(result).toEqual({ kind: 'legacy', value: INVALID_CNPJ })
  })

  it('blocks a German VAT number with a wrong check digit', () => {
    const draft = newIdentifierDraft('EU_VAT', 'DE136695977', true)
    expect(buildIdentifierSubmission([draft], 'DE')).toEqual({
      kind: 'blocked',
      keys: [draft.key],
    })
  })
})

describe('list editing', () => {
  it('moves the new primary to the top', () => {
    const first = newIdentifierDraft('FR_SIREN', '1', true)
    const second = newIdentifierDraft('EU_VAT', '2')
    const result = setPrimaryIdentifier([first, second], second.key)
    expect(result.map((draft) => [draft.scheme, draft.isPrimary])).toEqual([
      ['EU_VAT', true],
      ['FR_SIREN', false],
    ])
  })

  it('promotes the next identifier when the primary is removed', () => {
    const first = newIdentifierDraft('FR_SIREN', '1', true)
    const second = newIdentifierDraft('EU_VAT', '2')
    const result = removeIdentifier([first, second], first.key)
    expect(result).toHaveLength(1)
    expect(result[0]?.isPrimary).toBe(true)
  })

  it('makes the first added identifier primary', () => {
    expect(addIdentifier([], 'US_EIN')[0]?.isPrimary).toBe(true)
  })
})

describe('initialIdentifierDrafts', () => {
  it('reads saved rows, primary first', () => {
    const drafts = draftsFromIdentifiers([
      {
        id: 1,
        scheme: 'EU_VAT',
        value: 'FR44732829320',
        display: 'FR 44 732829320',
        issuingCountry: 'FR',
        isPrimary: false,
        validationState: 'valid',
      },
      {
        id: 2,
        scheme: 'FR_SIREN',
        value: '732829320',
        display: '732 829 320',
        issuingCountry: 'FR',
        isPrimary: true,
        validationState: 'valid',
      },
    ])
    expect(drafts.map((draft) => draft.value)).toEqual([
      '732 829 320',
      'FR 44 732829320',
    ])
  })

  it('turns the old CNPJ column into the primary identifier', () => {
    const drafts = initialIdentifierDrafts({
      identifiers: [],
      country: 'BR',
      partyKind: 'lab',
      legacyValue: VALID_CNPJ,
    })
    expect(drafts).toHaveLength(1)
    expect(drafts[0]).toMatchObject({
      scheme: 'BR_CNPJ',
      value: VALID_CNPJ,
      isPrimary: true,
    })
  })

  it('offers the country’s primary scheme when nothing is saved', () => {
    const drafts = initialIdentifierDrafts({
      identifiers: undefined,
      country: 'FR',
      partyKind: 'lab',
    })
    expect(drafts.map((draft) => draft.scheme)).toEqual(['FR_SIREN'])
  })
})

describe('country rules', () => {
  it('offers the country’s schemes not yet in the list', () => {
    const offered = addableIdentifierSchemes({
      country: 'FR',
      partyKind: 'lab',
      drafts: [newIdentifierDraft('FR_SIREN', '', true)],
    })
    expect(offered).toContain('EU_VAT')
    expect(offered).toContain('FR_SIRET')
    expect(offered).not.toContain('FR_SIREN')
  })

  it('lists the numbers a French lab must never store', () => {
    expect(neverCollectIdentifiers('FR')).toEqual(['FR_NIR'])
    expect(neverCollectIdentifiers('BR')).toEqual([])
  })

  it('knows what prints where', () => {
    expect(identifierPrintTargets('BR_CNPJ', 'BR', 'lab')).toEqual([
      'invoice',
      'certificate',
    ])
    expect(identifierPrintTargets('FR_SIREN', 'FR', 'lab')).toEqual(['invoice'])
    expect(identifierPrintTargets('US_EIN', 'US', 'customer')).toEqual([])
  })

  it('names the EU VAT number the way the country does', () => {
    expect(identifierLocalName('EU_VAT', 'DE')).toBe('USt-IdNr.')
    expect(identifierLocalName('EU_VAT', 'FR')).toBe('TVA intracommunautaire')
    expect(identifierLocalName('FR_SIREN', 'FR')).toBe('SIREN')
  })
})
