import { describe, expect, it } from 'vitest'

import { parseOfficerForm, parseRetentionYears } from './privacy-forms'

describe('parseRetentionYears', () => {
  it('reads an empty field as the country default', () => {
    expect(parseRetentionYears('  ', 8)).toEqual({ ok: true, years: null })
  })

  it('refuses a period below the legal minimum', () => {
    expect(parseRetentionYears('7', 8)).toMatchObject({ ok: false })
    expect(parseRetentionYears('12', 8)).toEqual({ ok: true, years: 12 })
  })

  it('refuses fractions, signs and periods out of range', () => {
    expect(parseRetentionYears('2.5', 1)).toMatchObject({ ok: false })
    expect(parseRetentionYears('-3', 1)).toMatchObject({ ok: false })
    expect(parseRetentionYears('0', 1)).toMatchObject({ ok: false })
    expect(parseRetentionYears('101', 1)).toMatchObject({ ok: false })
  })
})

describe('parseOfficerForm', () => {
  const empty = { name: '', title: '', email: '', phone: '' }

  it('allows an empty block where the country does not require one', () => {
    expect(parseOfficerForm(empty, false)).toEqual({
      ok: true,
      value: { name: null, title: null, email: null, phone: null },
    })
  })

  it('requires a name or title and a way to reach the person where the law requires an officer', () => {
    expect(parseOfficerForm(empty, true)).toMatchObject({
      ok: false,
      field: 'name',
    })
    expect(
      parseOfficerForm({ ...empty, title: 'Privacy officer' }, true),
    ).toMatchObject({ ok: false, field: 'email' })
    expect(
      parseOfficerForm(
        { ...empty, title: 'Privacy officer', email: ' Privacy@Lab.CA ' },
        true,
      ),
    ).toEqual({
      ok: true,
      value: {
        name: null,
        title: 'Privacy officer',
        email: 'privacy@lab.ca',
        phone: null,
      },
    })
  })

  it('refuses a malformed e-mail', () => {
    expect(
      parseOfficerForm({ ...empty, email: 'not-an-email' }, false),
    ).toMatchObject({
      ok: false,
      field: 'email',
    })
  })
})
