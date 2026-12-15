import { describe, expect, it } from 'vitest'
import {
  emptyTaxRegistrationForm,
  parseTaxRegistrationForm,
  taxCountries,
} from './taxes-model'

describe('tax registration form', () => {
  it('lists the countries that have tax rules, never Brazil', () => {
    expect(taxCountries()).toContain('CA')
    expect(taxCountries()).toContain('US')
    expect(taxCountries()).not.toContain('BR')
  })

  it('preselects the only tax of a VAT country', () => {
    expect(emptyTaxRegistrationForm('FR').taxType).toBe('VAT')
    expect(emptyTaxRegistrationForm('CA').taxType).toBe('')
  })

  it('requires a state and a rate for US sales tax', () => {
    const form = {
      ...emptyTaxRegistrationForm('US'),
      registrationNumber: '600-123456',
    }
    expect(parseTaxRegistrationForm(form)).toEqual({
      ok: false,
      error: 'Escolha o estado ou a província.',
    })
    expect(
      parseTaxRegistrationForm({ ...form, subdivision: 'US-NC' }),
    ).toMatchObject({ ok: false })
    expect(
      parseTaxRegistrationForm({
        ...form,
        subdivision: 'US-NC',
        ratePercent: '6,75',
      }),
    ).toEqual({
      ok: true,
      payload: {
        country: 'US',
        subdivision: 'US-NC',
        taxType: 'US_SALES_TAX',
        registrationNumber: '600-123456',
        ratePercent: '6.75',
        appliesToCalibration: true,
      },
    })
  })

  it('accepts a state where calibration is not taxable without a rate', () => {
    expect(
      parseTaxRegistrationForm({
        ...emptyTaxRegistrationForm('US'),
        subdivision: 'US-TX',
        appliesToCalibration: false,
      }),
    ).toMatchObject({ ok: true })
  })

  it('refuses an over-precise rate', () => {
    expect(
      parseTaxRegistrationForm({
        ...emptyTaxRegistrationForm('CA'),
        taxType: 'QST',
        subdivision: 'CA-QC',
        ratePercent: '9.97511',
      }),
    ).toMatchObject({ ok: false })
  })
})
