import type { LegalMetrologyAuthorization } from '@calibra-facil/contracts'
import {
  LegalMetrologyAuthorizationInputSchema,
  type LegalMetrologyAuthorizationInput,
} from '@calibra-facil/schemas'
import {
  isLegalMetrologyAuthorizationKind,
  LEGAL_METROLOGY_CAPABILITIES,
  legalMetrologyAuthorizationKindInfo,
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
  instrumentCategories: string
  capabilities: LegalMetrologyCapability[]
  validFrom: string
  validUntil: string
  sealIdentifiers: string
  markSupply: Record<string, string>
  notes: string
}

export type AuthorizationFormField =
  | 'number'
  | 'capabilities'
  | 'validUntil'
  | 'region'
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
    instrumentCategories: '',
    capabilities: [...info.capabilities],
    validFrom: '',
    validUntil: '',
    sealIdentifiers: '',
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
    instrumentCategories: row.instrumentCategories.join('\n'),
    capabilities: row.capabilities.filter(isCapability),
    validFrom: row.validFrom ?? '',
    validUntil: row.validUntil ?? '',
    sealIdentifiers: row.sealIdentifiers.join('\n'),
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

export function splitList(value: string): string[] {
  const items = value
    .split(/[\n,;]/)
    .map((item) => item.trim())
    .filter((item) => item.length > 0)
  return [...new Set(items)]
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
      return path
    default:
      return 'form'
  }
}

export function parseAuthorizationForm(
  form: AuthorizationFormState,
): AuthorizationFormResult {
  const parsed = LegalMetrologyAuthorizationInputSchema.safeParse({
    kind: form.kind,
    unitId: form.unitId,
    authority: form.authority,
    number: form.number,
    region: form.region,
    instrumentCategories: splitList(form.instrumentCategories),
    capabilities: form.capabilities,
    validFrom: form.validFrom || null,
    validUntil: form.validUntil || null,
    sealIdentifiers: splitList(form.sealIdentifiers),
    markSupply: form.markSupply,
    notes: form.notes,
  })
  if (parsed.success) return { ok: true, payload: parsed.data }
  const errors: Partial<Record<AuthorizationFormField, string>> = {}
  for (const issue of parsed.error.issues) {
    const field = fieldOf(issue.path[0])
    errors[field] ??= translateUiText(issue.message)
  }
  return { ok: false, errors }
}
