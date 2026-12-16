import type { LegalMetrologyAuthorization } from '@calibra-facil/contracts'
import {
  LegalMetrologyAuthorizationInputSchema,
  type LegalMetrologyAuthorizationInput,
} from '@calibra-facil/schemas'
import { t } from '@lingui/core/macro'
import {
  isLegalMetrologyAuthorizationKind,
  LEGAL_METROLOGY_CAPABILITIES,
  legalMetrologyAuthorizationKindInfo,
  type LegalInstrumentCategory,
  type LegalMetrologyCapability,
} from '@calibra-facil/shared/country/legal-metrology'
import type { LegalMetrologyAuthorizationKind } from '@calibra-facil/shared/country/types'
import { translateUiText } from '@calibra-facil/shared/ui-text'

export type AuthorizationFormState = {
  kind: LegalMetrologyAuthorizationKind
  unitId: number | null
  authority: string
  number: string
  region: string
  coverage: AuthorizationCoverage
  instrumentCategories: LegalInstrumentCategory[]
  scopeDescription: string
  capabilities: LegalMetrologyCapability[]
  validFrom: string
  validUntil: string
  markSupply: Record<string, string>
  notes: string
}

type AuthorizationCoverage = 'all' | 'categories'

export type AuthorizationFormField =
  | 'number'
  | 'capabilities'
  | 'validUntil'
  | 'region'
  | 'instrumentCategories'
  | 'form'

export function emptyAuthorizationForm(
  kind: LegalMetrologyAuthorizationKind,
): AuthorizationFormState {
  const info = legalMetrologyAuthorizationKindInfo(kind)
  return {
    kind,
    unitId: null,
    authority: info.defaultAuthority ?? '',
    number: '',
    region: '',
    coverage: 'all',
    instrumentCategories: [],
    scopeDescription: '',
    capabilities: [...info.capabilities],
    validFrom: '',
    validUntil: '',
    markSupply: {},
    notes: '',
  }
}

function isCapability(value: string): value is LegalMetrologyCapability {
  return LEGAL_METROLOGY_CAPABILITIES.some((capability) => capability === value)
}

export function authorizationFormFrom(
  row: LegalMetrologyAuthorization,
): AuthorizationFormState {
  const kind = isLegalMetrologyAuthorizationKind(row.kind) ? row.kind : 'OTHER'
  return {
    kind,
    unitId: row.unitId,
    authority: row.authority ?? '',
    number: row.number,
    region: row.region ?? '',
    coverage: row.instrumentCategories.length === 0 ? 'all' : 'categories',
    instrumentCategories: [...row.instrumentCategories],
    scopeDescription: row.scopeDescription ?? '',
    capabilities: row.capabilities.filter(isCapability),
    validFrom: row.validFrom ?? '',
    validUntil: row.validUntil ?? '',
    markSupply: { ...row.markSupply },
    notes: row.notes ?? '',
  }
}

export function changeAuthorizationKind(
  form: AuthorizationFormState,
  kind: LegalMetrologyAuthorizationKind,
): AuthorizationFormState {
  const info = legalMetrologyAuthorizationKindInfo(kind)
  const previous = legalMetrologyAuthorizationKindInfo(form.kind)
  return {
    ...form,
    kind,
    authority:
      form.authority === '' || form.authority === previous.defaultAuthority
        ? (info.defaultAuthority ?? '')
        : form.authority,
    capabilities: [...info.capabilities],
    region: info.region === null ? '' : form.region,
    markSupply: {},
  }
}

export function toggleInstrumentCategory(
  form: AuthorizationFormState,
  category: LegalInstrumentCategory,
  on: boolean,
): AuthorizationFormState {
  const instrumentCategories = on
    ? [...new Set([...form.instrumentCategories, category])]
    : form.instrumentCategories.filter((item) => item !== category)
  return { ...form, instrumentCategories }
}

export type AuthorizationFormResult =
  | { ok: true; payload: LegalMetrologyAuthorizationInput }
  | { ok: false; errors: Partial<Record<AuthorizationFormField, string>> }

function fieldOf(path: PropertyKey | undefined): AuthorizationFormField {
  switch (path) {
    case 'number':
    case 'capabilities':
    case 'validUntil':
    case 'region':
    case 'instrumentCategories':
      return path
    default:
      return 'form'
  }
}

export function parseAuthorizationForm(
  form: AuthorizationFormState,
): AuthorizationFormResult {
  const categories = form.coverage === 'all' ? [] : form.instrumentCategories
  const parsed = LegalMetrologyAuthorizationInputSchema.safeParse({
    kind: form.kind,
    unitId: form.unitId,
    authority: form.authority,
    number: form.number,
    region: form.region,
    instrumentCategories: categories,
    scopeDescription: form.scopeDescription,
    capabilities: form.capabilities,
    validFrom: form.validFrom || null,
    validUntil: form.validUntil || null,
    markSupply: form.markSupply,
    notes: form.notes,
  })
  const errors: Partial<Record<AuthorizationFormField, string>> = {}
  if (form.coverage === 'categories' && categories.length === 0) {
    errors.instrumentCategories = t`Marque ao menos um tipo de instrumento, ou escolha todos`
  }
  if (parsed.success && Object.keys(errors).length === 0) {
    return { ok: true, payload: parsed.data }
  }
  if (parsed.success) return { ok: false, errors }
  for (const issue of parsed.error.issues) {
    const field = fieldOf(issue.path[0])
    errors[field] ??= translateUiText(issue.message)
  }
  return { ok: false, errors }
}
