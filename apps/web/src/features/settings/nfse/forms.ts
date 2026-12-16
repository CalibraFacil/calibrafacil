import { t } from '@lingui/core/macro'
import type {
  NfseFiscalProfile,
  ServiceFiscalCodeRow,
} from '@calibra-facil/contracts'
import {
  NfseFiscalProfileInputSchema,
  ServiceFiscalCodeInputSchema,
  type NfseEnvironment,
  type NfseFiscalProfileInput,
  type NfseIbsCbsSimplesRegime,
  type NfseIssRetention,
  type NfseSimplesActivity,
  type NfseSimplesOption,
  type NfseSimplesTaxRegime,
  type NfseSpecialTaxRegime,
  type ServiceFiscalCodeInput,
} from '@calibra-facil/schemas'
import {
  formatNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import { translateUiText } from '@calibra-facil/shared/ui-text'

export type NfseProfileForm = {
  municipalRegistration: string
  municipalityCode: string
  simplesOption: NfseSimplesOption | ''
  simplesTaxRegime: NfseSimplesTaxRegime | ''
  ibsCbsSimplesRegime: NfseIbsCbsSimplesRegime | ''
  specialTaxRegime: NfseSpecialTaxRegime
  signingCertificateId: string
  environment: NfseEnvironment
  dpsSeries: string
  nextDpsNumber: string
  approximateTaxPercent: string
  fallbackServiceId: string
}

export type FormErrors<TForm> = Partial<Record<keyof TForm, string>>

export type ParsedForm<TForm, TPayload> =
  | { ok: true; payload: TPayload }
  | { ok: false; errors: FormErrors<TForm> }

function percentText(bps: number | null): string {
  return bps === null ? '' : formatNumberInput(bps / 100)
}

function percentToBps(text: string): number | null | undefined {
  if (text.trim() === '') return null
  const value = parseNumberInput(text)
  if (value === null || !Number.isFinite(value) || value < 0) return undefined
  return Math.round(value * 100)
}

function idOrNull(text: string): number | null {
  const id = Number(text)
  return text !== '' && Number.isInteger(id) && id > 0 ? id : null
}

export function profileFormFrom(
  profile: NfseFiscalProfile | null,
  emitterMunicipalityCode: string | null = null,
): NfseProfileForm {
  return {
    municipalRegistration: profile?.municipalRegistration ?? '',
    municipalityCode:
      profile?.municipalityCode || emitterMunicipalityCode || '',
    simplesOption: profile?.simplesOption ?? '',
    simplesTaxRegime: profile?.simplesTaxRegime ?? '',
    ibsCbsSimplesRegime: profile?.ibsCbsSimplesRegime ?? '',
    specialTaxRegime: profile?.specialTaxRegime ?? 'none',
    signingCertificateId:
      profile?.signingCertificateId == null
        ? ''
        : String(profile.signingCertificateId),
    environment: profile?.environment ?? 'restricted_production',
    dpsSeries: String(profile?.dpsSeries ?? 1),
    nextDpsNumber: String(profile?.nextDpsNumber ?? 1),
    approximateTaxPercent: percentText(profile?.approximateTaxBps ?? null),
    fallbackServiceId:
      profile?.fallbackServiceId == null
        ? ''
        : String(profile.fallbackServiceId),
  }
}

const PROFILE_FIELDS: readonly (keyof NfseProfileForm)[] = [
  'municipalRegistration',
  'municipalityCode',
  'simplesOption',
  'simplesTaxRegime',
  'ibsCbsSimplesRegime',
  'specialTaxRegime',
  'signingCertificateId',
  'environment',
  'dpsSeries',
  'nextDpsNumber',
  'fallbackServiceId',
]

function profileField(path: PropertyKey | undefined) {
  if (path === 'approximateTaxBps') return 'approximateTaxPercent'
  return PROFILE_FIELDS.find((field) => field === path)
}

export function parseProfileForm(
  form: NfseProfileForm,
  options: { confirmProduction: boolean },
): ParsedForm<NfseProfileForm, NfseFiscalProfileInput> {
  const errors: FormErrors<NfseProfileForm> = {}
  if (form.simplesOption === '') {
    errors.simplesOption = t`Escolha a situação perante o Simples Nacional`
  }
  const approximateTaxBps = percentToBps(form.approximateTaxPercent)
  if (approximateTaxBps === undefined || (approximateTaxBps ?? 0) > 9999) {
    errors.approximateTaxPercent = t`Informe um percentual entre 0 e 99,99, ou deixe em branco`
  }
  const dpsSeries = Number(form.dpsSeries)
  const nextDpsNumber = Number(form.nextDpsNumber)
  if (!Number.isInteger(nextDpsNumber) || nextDpsNumber < 1) {
    errors.nextDpsNumber = t`Informe um número inteiro a partir de 1`
  }

  const parsed = NfseFiscalProfileInputSchema.safeParse({
    municipalRegistration: form.municipalRegistration,
    municipalityCode: form.municipalityCode,
    simplesOption: form.simplesOption === '' ? undefined : form.simplesOption,
    simplesTaxRegime:
      form.simplesOption === 'me_epp' && form.simplesTaxRegime !== ''
        ? form.simplesTaxRegime
        : null,
    ibsCbsSimplesRegime:
      form.simplesOption === 'me_epp' && form.ibsCbsSimplesRegime !== ''
        ? form.ibsCbsSimplesRegime
        : null,
    specialTaxRegime: form.specialTaxRegime,
    signingCertificateId: idOrNull(form.signingCertificateId),
    environment: form.environment,
    ...(options.confirmProduction ? { confirmProduction: true } : {}),
    dpsSeries: Number.isInteger(dpsSeries) ? dpsSeries : 0,
    nextDpsNumber: errors.nextDpsNumber ? undefined : nextDpsNumber,
    approximateTaxBps: approximateTaxBps ?? null,
    fallbackServiceId: idOrNull(form.fallbackServiceId),
  })

  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = profileField(issue.path[0])
      if (field && !errors[field]) {
        errors[field] = translateUiText(issue.message)
      }
    }
  }
  if (!parsed.success || Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, payload: parsed.data }
}

export function movesToProduction(
  form: NfseProfileForm,
  saved: NfseFiscalProfile | null,
): boolean {
  return (
    form.environment === 'production' && saved?.environment !== 'production'
  )
}

export type ServiceCodeForm = {
  nationalTaxCode: string
  municipalTaxCode: string
  nbsCode: string
  issRatePercent: string
  issRetention: NfseIssRetention | ''
  simplesActivityCode: NfseSimplesActivity | ''
  ibsCbsOperationAtLab: string
  ibsCbsOperationOnSite: string
  ibsCbsCst: string
  ibsCbsClassCode: string
}

export function serviceCodeFormFrom(
  code: ServiceFiscalCodeRow['code'],
): ServiceCodeForm {
  return {
    nationalTaxCode: code?.nationalTaxCode ?? '',
    municipalTaxCode: code?.municipalTaxCode ?? '',
    nbsCode: code?.nbsCode ?? '',
    issRatePercent: percentText(code?.issRateBps ?? null),
    issRetention: code?.issRetention ?? '',
    simplesActivityCode: code?.simplesActivityCode ?? '',
    ibsCbsOperationAtLab: code?.ibsCbsOperationAtLab ?? '',
    ibsCbsOperationOnSite: code?.ibsCbsOperationOnSite ?? '',
    ibsCbsCst: code?.ibsCbsCst ?? '',
    ibsCbsClassCode: code?.ibsCbsClassCode ?? '',
  }
}

const SERVICE_CODE_FIELDS: readonly (keyof ServiceCodeForm)[] = [
  'nationalTaxCode',
  'municipalTaxCode',
  'nbsCode',
  'issRetention',
  'simplesActivityCode',
  'ibsCbsOperationAtLab',
  'ibsCbsOperationOnSite',
  'ibsCbsCst',
  'ibsCbsClassCode',
]

function serviceCodeField(path: PropertyKey | undefined) {
  if (path === 'issRateBps') return 'issRatePercent'
  return SERVICE_CODE_FIELDS.find((field) => field === path)
}

export function parseServiceCodeForm(
  form: ServiceCodeForm,
): ParsedForm<ServiceCodeForm, ServiceFiscalCodeInput> {
  const errors: FormErrors<ServiceCodeForm> = {}
  if (form.nationalTaxCode.trim() === '') {
    errors.nationalTaxCode = t`Informe o código de tributação nacional`
  }
  if (form.nbsCode.trim() === '') {
    errors.nbsCode = t`Informe o código NBS: a nota que declara IBS e CBS exige`
  }
  if (form.issRetention === '') {
    errors.issRetention = t`Escolha a regra de retenção do ISS`
  }
  const issRateBps = percentToBps(form.issRatePercent)
  if (issRateBps === undefined) {
    errors.issRatePercent = t`Informe a alíquota em percentual, ou deixe em branco`
  }

  const parsed = ServiceFiscalCodeInputSchema.safeParse({
    nationalTaxCode: form.nationalTaxCode,
    municipalTaxCode: form.municipalTaxCode,
    nbsCode: form.nbsCode,
    issRateBps: issRateBps ?? null,
    issRetention: form.issRetention === '' ? undefined : form.issRetention,
    simplesActivityCode:
      form.simplesActivityCode === '' ? null : form.simplesActivityCode,
    ibsCbsOperationAtLab: form.ibsCbsOperationAtLab,
    ibsCbsOperationOnSite: form.ibsCbsOperationOnSite,
    ibsCbsCst: form.ibsCbsCst,
    ibsCbsClassCode: form.ibsCbsClassCode,
  })
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = serviceCodeField(issue.path[0])
      if (field && !errors[field]) {
        errors[field] = translateUiText(issue.message)
      }
    }
  }
  if (!parsed.success || Object.keys(errors).length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, payload: parsed.data }
}

export function formatNationalTaxCode(code: string): string {
  return /^\d{6}$/.test(code)
    ? `${code.slice(0, 2)}.${code.slice(2, 4)}.${code.slice(4)}`
    : code
}

export function formatNbsCode(code: string): string {
  return /^\d{9}$/.test(code)
    ? `${code.slice(0, 1)}.${code.slice(1, 5)}.${code.slice(5, 7)}.${code.slice(7)}`
    : code
}

export function formatRateBps(bps: number): string {
  return `${formatNumberInput(bps / 100)}%`
}

export type IbsCbsReadiness = {
  regimeMissing: boolean
  completeServices: number
  totalServices: number
}

export function ibsCbsReadiness(
  profile: NfseFiscalProfile | null,
  services: ServiceFiscalCodeRow[],
): IbsCbsReadiness {
  const mePp = profile?.simplesOption === 'me_epp'
  const active = services.filter((row) => row.isActive)
  const complete = active.filter((row) => {
    const code = row.code
    if (!code) return false
    return Boolean(
      code.nbsCode &&
      code.ibsCbsOperationAtLab &&
      code.ibsCbsOperationOnSite &&
      code.ibsCbsCst &&
      code.ibsCbsClassCode &&
      (!mePp || code.simplesActivityCode),
    )
  })
  return {
    regimeMissing: mePp && !profile?.ibsCbsSimplesRegime,
    completeServices: complete.length,
    totalServices: active.length,
  }
}
