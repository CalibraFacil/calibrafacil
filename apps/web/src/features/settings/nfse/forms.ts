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
  type NfseIssRetention,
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

/**
 * The NFS-e settings forms: what a person types, and the payload the API takes.
 *
 * A fiscal choice has no preselected value here. The Simples Nacional
 * situation and the retention rule start empty and must be chosen: the lab's
 * accountant decides them, the form never does.
 */

export type NfseProfileForm = {
  municipalRegistration: string
  municipalityCode: string
  simplesOption: NfseSimplesOption | ''
  simplesTaxRegime: NfseSimplesTaxRegime | ''
  specialTaxRegime: NfseSpecialTaxRegime
  /** The certificate id as text; empty for none. */
  signingCertificateId: string
  environment: NfseEnvironment
  dpsSeries: string
  nextDpsNumber: string
  /** A percentage as typed ("16,5"); empty declares none. */
  approximateTaxPercent: string
  /** The service id as text; empty for none. */
  fallbackServiceId: string
}

export type FormErrors<TForm> = Partial<Record<keyof TForm, string>>

export type ParsedForm<TForm, TPayload> =
  | { ok: true; payload: TPayload }
  | { ok: false; errors: FormErrors<TForm> }

/** Basis points as an editable percentage in the active locale. */
function percentText(bps: number | null): string {
  return bps === null ? '' : formatNumberInput(bps / 100)
}

/**
 * A typed percentage as basis points; `null` for an empty field, `undefined`
 * for text that is not a number.
 */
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
): NfseProfileForm {
  return {
    municipalRegistration: profile?.municipalRegistration ?? '',
    municipalityCode: profile?.municipalityCode ?? '',
    simplesOption: profile?.simplesOption ?? '',
    simplesTaxRegime: profile?.simplesTaxRegime ?? '',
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

/**
 * The profile payload, or the errors of each field. `confirmProduction` is
 * set by the confirmation dialog, never by the form itself.
 */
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

/** Whether saving `form` moves the unit from another environment to production. */
export function movesToProduction(
  form: NfseProfileForm,
  saved: NfseFiscalProfile | null,
): boolean {
  return (
    form.environment === 'production' && saved?.environment !== 'production'
  )
}

// ---------------------------------------------------------------------------
// Fiscal codes of a service
// ---------------------------------------------------------------------------

export type ServiceCodeForm = {
  nationalTaxCode: string
  municipalTaxCode: string
  nbsCode: string
  /** A percentage as typed ("2,5"); empty when the note shows no ISS rate. */
  issRatePercent: string
  issRetention: NfseIssRetention | ''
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
  }
}

const SERVICE_CODE_FIELDS: readonly (keyof ServiceCodeForm)[] = [
  'nationalTaxCode',
  'municipalTaxCode',
  'nbsCode',
  'issRetention',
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

/** `170901` as the LC 116 list writes it: `17.09.01`. */
export function formatNationalTaxCode(code: string): string {
  return /^\d{6}$/.test(code)
    ? `${code.slice(0, 2)}.${code.slice(2, 4)}.${code.slice(4)}`
    : code
}

/** `114044200` as the NBS writes it: `1.1404.42.00`. */
export function formatNbsCode(code: string): string {
  return /^\d{9}$/.test(code)
    ? `${code.slice(0, 1)}.${code.slice(1, 5)}.${code.slice(5, 7)}.${code.slice(7)}`
    : code
}

/** Basis points as a percentage for display ("2,5%"). */
export function formatRateBps(bps: number): string {
  return `${formatNumberInput(bps / 100)}%`
}
