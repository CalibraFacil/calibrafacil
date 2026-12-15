import { t } from '@lingui/core/macro'
import {
  allowedTaxTypes,
  countryTaxProfile,
  isValidRatePercent,
  type TaxType,
} from '@calibra-facil/shared/tax'
import { SUPPORTED_COUNTRIES } from '@calibra-facil/shared/country'

export type TaxRegistrationForm = {
  country: string
  subdivision: string
  taxType: TaxType | ''
  registrationNumber: string
  ratePercent: string
  appliesToCalibration: boolean
}

export type TaxRegistrationPayload = {
  country: string
  subdivision: string | null
  taxType: TaxType
  registrationNumber: string | null
  ratePercent: string | null
  appliesToCalibration: boolean
}

export function taxCountries(): string[] {
  return SUPPORTED_COUNTRIES.filter(
    (code) => countryTaxProfile(code).system !== 'none',
  )
}

export function emptyTaxRegistrationForm(country: string): TaxRegistrationForm {
  const types = allowedTaxTypes(country)
  return {
    country,
    subdivision: '',
    taxType: types.length === 1 ? (types[0] ?? '') : '',
    registrationNumber: '',
    ratePercent: '',
    appliesToCalibration: true,
  }
}

export function needsSubdivision(form: Pick<TaxRegistrationForm, 'taxType'>) {
  return (
    form.taxType === 'US_SALES_TAX' ||
    form.taxType === 'PST' ||
    form.taxType === 'QST'
  )
}

export function parseTaxRegistrationForm(
  form: TaxRegistrationForm,
):
  | { ok: true; payload: TaxRegistrationPayload }
  | { ok: false; error: string } {
  if (!form.country) return { ok: false, error: t`Escolha o país.` }
  if (!form.taxType) return { ok: false, error: t`Escolha o imposto.` }
  if (needsSubdivision(form) && !form.subdivision) {
    return { ok: false, error: t`Escolha o estado ou a província.` }
  }
  const rate = form.ratePercent.trim().replace(',', '.')
  if (rate && !isValidRatePercent(rate)) {
    return {
      ok: false,
      error: t`Informe a alíquota com até 4 casas decimais, entre 0 e 100.`,
    }
  }
  if (form.taxType === 'US_SALES_TAX' && form.appliesToCalibration && !rate) {
    return {
      ok: false,
      error: t`Informe a alíquota do estado: não há tabela de impostos sobre vendas.`,
    }
  }
  return {
    ok: true,
    payload: {
      country: form.country,
      subdivision: form.subdivision || null,
      taxType: form.taxType,
      registrationNumber: form.registrationNumber.trim() || null,
      ratePercent: rate || null,
      appliesToCalibration: form.appliesToCalibration,
    },
  }
}
