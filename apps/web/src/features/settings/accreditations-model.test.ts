import { describe, expect, it } from 'vitest'

import type { LaboratoryAccreditation } from '@calibra-facil/contracts'

import {
  accreditationDraftProblem,
  accreditationPayload,
  accreditationRowTitle,
  bodyOptions,
  createAccreditationDraft,
  defaultBodyForCountry,
  labelPlacement,
  numberFormatHint,
  orderWithFirst,
  primaryAccreditationId,
  withBody,
} from './accreditations-model'

function accreditation(
  overrides: Partial<LaboratoryAccreditation> = {},
): LaboratoryAccreditation {
  return {
    id: 1,
    bodyCode: 'a2la',
    bodyName: null,
    number: '7486.01',
    scopeLabel: null,
    unitId: null,
    grantedAt: null,
    validFrom: '2027-03-01',
    validUntil: '2027-03-05',
    active: true,
    position: 0,
    scopeUrl: null,
    markImageUrl: null,
    combinedMarkImageUrl: null,
    combinedMarkAuthorized: false,
    markOnLabels: false,
    status: 'active',
    scopeLineCount: 0,
    ...overrides,
  }
}

describe('accreditation form', () => {
  it('REGRESSION #416: an A2LA number loads and saves as 7486.01, never 748601', () => {
    const draft = createAccreditationDraft(accreditation())
    expect(draft.number).toBe('7486.01')
    expect(accreditationPayload(draft)).toMatchObject({
      bodyCode: 'a2la',
      number: '7486.01',
      validFrom: '2027-03-01',
      validUntil: '2027-03-05',
    })
  })

  it('keeps a Cgcre number as digits, and moving away keeps the number as typed', () => {
    const draft = createAccreditationDraft(accreditation())
    expect(withBody(draft, 'cgcre').number).toBe('748601')
    expect(withBody(draft, 'ukas').number).toBe('7486.01')
    expect(
      accreditationPayload({
        ...createAccreditationDraft(null),
        bodyCode: 'cgcre',
        number: 'RBC 0123',
      })?.number,
    ).toBe('0123')
  })

  it('sends the free-text name only for another body', () => {
    const draft = createAccreditationDraft(accreditation({ bodyName: 'stale' }))
    expect(accreditationPayload(draft)?.bodyName).toBeNull()
    expect(
      accreditationPayload({
        ...draft,
        bodyCode: 'other',
        bodyName: ' Organismo Exemplo ',
      })?.bodyName,
    ).toBe('Organismo Exemplo')
  })

  it('says what is missing, and validates only length, characters and dates', () => {
    const empty = createAccreditationDraft(null)
    expect(accreditationDraftProblem(empty)).toBe('body')
    expect(accreditationPayload(empty)).toBeNull()
    const draft = createAccreditationDraft(accreditation())
    expect(accreditationDraftProblem({ ...draft, bodyCode: 'other' })).toBe(
      'body_name',
    )
    expect(accreditationDraftProblem({ ...draft, number: ' ' })).toBe('number')
    expect(accreditationDraftProblem({ ...draft, number: '<b>1</b>' })).toBe(
      'number_characters',
    )
    expect(
      accreditationDraftProblem({
        ...draft,
        validFrom: '2027-04-01',
        validUntil: '2027-03-01',
      }),
    ).toBe('dates')
    expect(accreditationDraftProblem(draft)).toBeNull()
  })

  it('warns, never blocks, when the number does not look like the body format', () => {
    const draft = createAccreditationDraft(null)
    expect(
      numberFormatHint({ ...draft, bodyCode: 'cofrac', number: '5904' }),
    ).toEqual({ example: '2-5904' })
    expect(
      numberFormatHint({ ...draft, bodyCode: 'cofrac', number: '2-5904' }),
    ).toBeNull()
    expect(
      accreditationPayload({ ...draft, bodyCode: 'cofrac', number: '5904' }),
    ).not.toBeNull()
  })

  it('never sends the label choice for a body that forbids the mark on labels', () => {
    const draft = createAccreditationDraft(
      accreditation({ bodyCode: 'aa', number: '0612', markOnLabels: true }),
    )
    expect(labelPlacement('aa')).toBe('forbidden')
    expect(accreditationPayload(draft)?.markOnLabels).toBe(false)
    expect(withBody({ ...draft, bodyCode: 'cofrac' }, 'aa').markOnLabels).toBe(
      false,
    )
  })

  it('proposes the body of the lab country when it has only one', () => {
    expect(defaultBodyForCountry('BR')).toBe('cgcre')
    expect(defaultBodyForCountry('GB')).toBe('ukas')
    expect(defaultBodyForCountry('US')).toBe('')
    expect(createAccreditationDraft(null, 'ukas').bodyCode).toBe('ukas')
    expect(bodyOptions('MX')[0]?.code).toBe('ema')
  })
})

describe('accreditation list', () => {
  it('names each row by body and number, as the certificate prints it', () => {
    expect(accreditationRowTitle(accreditation())).toBe('A2LA 7486.01')
    expect(
      accreditationRowTitle(
        accreditation({ bodyCode: 'cgcre', number: '123' }),
      ),
    ).toBe('Cgcre CAL 123')
    expect(
      accreditationRowTitle(
        accreditation({ bodyCode: 'other', bodyName: 'OAA-X', number: 'L1' }),
      ),
    ).toBe('OAA-X L1')
  })

  it('takes the first active one as the principal, and moves a row to the top', () => {
    const list = [
      accreditation({ id: 1, active: false }),
      accreditation({ id: 2 }),
      accreditation({ id: 3 }),
    ]
    expect(primaryAccreditationId(list)).toBe(2)
    expect(orderWithFirst(list, 3)).toEqual([3, 1, 2])
    expect(primaryAccreditationId([])).toBeNull()
  })
})
