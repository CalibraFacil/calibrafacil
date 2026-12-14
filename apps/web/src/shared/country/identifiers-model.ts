import {
  IDENTIFIER_SCHEMES,
  IDENTIFIER_SCHEME_KEYS,
  checkIdentifier,
  getCountryProfile,
  identifierSchemesForParty,
  normalizeCountryCode,
  type IdentifierCheck,
  type IdentifierPrintTarget,
  type IdentifierSchemeKey,
  type IdentifierValidationState,
  type NeverCollectKey,
  type PartyKind,
} from '@calibra-facil/shared/country'
import type {
  PartyIdentifier,
  PartyIdentifierInput,
} from '@calibra-facil/schemas'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type IdentifierOwner = 'lab' | 'unit' | 'customer'

export type IdentifierVerification = NonNullable<
  PartyIdentifier['verification']
>

export type IdentifierDraft = {
  key: string
  scheme: IdentifierSchemeKey
  value: string
  isPrimary: boolean
  savedValue: string | null
  verification: IdentifierVerification | null
}

export type IdentifierBadgeState =
  | 'valid'
  | 'verified'
  | 'checksum_warning'
  | 'format_warning'
  | 'unchecked'
  | 'empty'

export type IdentifierEvaluation = {
  state: IdentifierBadgeState
  tone: SignalTone
  blocking: boolean
  check: IdentifierCheck | null
}

const EU_MEMBER_STATES = new Set([
  'AT',
  'BE',
  'BG',
  'CY',
  'CZ',
  'DE',
  'DK',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'HU',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SE',
  'SI',
  'SK',
])

export function isIdentifierSchemeKey(
  value: string,
): value is IdentifierSchemeKey {
  return IDENTIFIER_SCHEME_KEYS.some((key) => key === value)
}

let draftCounter = 0

function nextDraftKey(): string {
  draftCounter += 1
  return `identifier-${draftCounter}`
}

export function newIdentifierDraft(
  scheme: IdentifierSchemeKey,
  value = '',
  isPrimary = false,
): IdentifierDraft {
  return {
    key: nextDraftKey(),
    scheme,
    value,
    isPrimary,
    savedValue: null,
    verification: null,
  }
}

export function draftsFromIdentifiers(
  identifiers: ReadonlyArray<PartyIdentifier> | null | undefined,
): IdentifierDraft[] {
  const drafts = (identifiers ?? []).flatMap((identifier) => {
    if (!isIdentifierSchemeKey(identifier.scheme)) return []
    const value = identifier.display || identifier.value
    return [
      {
        key: nextDraftKey(),
        scheme: identifier.scheme,
        value,
        isPrimary: identifier.isPrimary,
        savedValue: value,
        verification: identifier.verification ?? null,
      },
    ]
  })
  return sortPrimaryFirst(drafts)
}

export function initialIdentifierDrafts({
  identifiers,
  country,
  partyKind,
  legacyValue,
}: {
  identifiers: ReadonlyArray<PartyIdentifier> | null | undefined
  country: string | null
  partyKind: PartyKind
  legacyValue?: string | null
}): IdentifierDraft[] {
  const fromRows = draftsFromIdentifiers(identifiers)
  if (fromRows.length > 0) return fromRows
  const primary = identifierSchemesForParty(country, partyKind)[0] ?? null
  const legacy = (legacyValue ?? '').trim()
  if (legacy && primary) {
    const draft = newIdentifierDraft(primary, legacy, true)
    return [{ ...draft, savedValue: legacy }]
  }
  return primary ? [newIdentifierDraft(primary, '', true)] : []
}

function sortPrimaryFirst(drafts: IdentifierDraft[]): IdentifierDraft[] {
  return [
    ...drafts.filter((draft) => draft.isPrimary),
    ...drafts.filter((draft) => !draft.isPrimary),
  ]
}

function verificationStillApplies(draft: IdentifierDraft): boolean {
  return (
    draft.verification !== null &&
    draft.verification.result === 'valid' &&
    draft.savedValue !== null &&
    draft.savedValue === draft.value
  )
}

function toneFor(state: IdentifierValidationState, blocking: boolean) {
  if (blocking) return 'critical' as const
  switch (state) {
    case 'valid':
      return 'ok' as const
    case 'checksum_warning':
    case 'format_warning':
      return 'warning' as const
    case 'unchecked':
      return 'neutral' as const
  }
}

export function evaluateIdentifier(
  draft: Pick<IdentifierDraft, 'scheme' | 'value'> &
    Partial<Pick<IdentifierDraft, 'savedValue' | 'verification'>>,
  country: string | null,
): IdentifierEvaluation {
  if (!draft.value.trim()) {
    return { state: 'empty', tone: 'neutral', blocking: false, check: null }
  }
  const check = checkIdentifier(draft.scheme, draft.value, {
    issuingCountry: normalizeCountryCode(country) ?? undefined,
  })
  const verified = verificationStillApplies({
    key: '',
    isPrimary: false,
    scheme: draft.scheme,
    value: draft.value,
    savedValue: draft.savedValue ?? null,
    verification: draft.verification ?? null,
  })
  if (verified && !check.blocking) {
    return { state: 'verified', tone: 'info', blocking: false, check }
  }
  return {
    state: check.state,
    tone: toneFor(check.state, check.blocking),
    blocking: check.blocking,
    check,
  }
}

export function isBrazilianLegacyScheme(scheme: IdentifierSchemeKey): boolean {
  return scheme === 'BR_CNPJ' || scheme === 'BR_CPF'
}

export type IdentifierSubmission =
  | { kind: 'identifiers'; identifiers: PartyIdentifierInput[] }
  | { kind: 'legacy'; value: string }
  | { kind: 'blocked'; keys: string[] }

export function buildIdentifierSubmission(
  drafts: ReadonlyArray<IdentifierDraft>,
  country: string | null,
): IdentifierSubmission {
  const filled = drafts.filter((draft) => draft.value.trim())
  const evaluated = filled.map((draft) => ({
    draft,
    evaluation: evaluateIdentifier(draft, country),
  }))
  const blocked = evaluated.filter(({ evaluation }) => evaluation.blocking)
  if (blocked.length > 0) {
    const onlyBrazilian =
      filled.length === 1 &&
      blocked.every(({ draft }) => isBrazilianLegacyScheme(draft.scheme))
    if (onlyBrazilian) {
      return { kind: 'legacy', value: filled[0]?.value.trim() ?? '' }
    }
    return { kind: 'blocked', keys: blocked.map(({ draft }) => draft.key) }
  }
  const primaryIndex = Math.max(
    0,
    evaluated.findIndex(({ draft }) => draft.isPrimary),
  )
  return {
    kind: 'identifiers',
    identifiers: evaluated.map(({ draft, evaluation }, index) => ({
      scheme: draft.scheme,
      value: evaluation.check?.value ?? draft.value.trim(),
      isPrimary: index === primaryIndex,
    })),
  }
}

export function setPrimaryIdentifier(
  drafts: ReadonlyArray<IdentifierDraft>,
  key: string,
): IdentifierDraft[] {
  return sortPrimaryFirst(
    drafts.map((draft) => ({ ...draft, isPrimary: draft.key === key })),
  )
}

export function removeIdentifier(
  drafts: ReadonlyArray<IdentifierDraft>,
  key: string,
): IdentifierDraft[] {
  const removed = drafts.find((draft) => draft.key === key)
  const rest = drafts.filter((draft) => draft.key !== key)
  if (removed?.isPrimary && rest[0] && !rest.some((draft) => draft.isPrimary)) {
    return [{ ...rest[0], isPrimary: true }, ...rest.slice(1)]
  }
  return rest
}

export function addIdentifier(
  drafts: ReadonlyArray<IdentifierDraft>,
  scheme: IdentifierSchemeKey,
): IdentifierDraft[] {
  return [...drafts, newIdentifierDraft(scheme, '', drafts.length === 0)]
}

export function updateIdentifierValue(
  drafts: ReadonlyArray<IdentifierDraft>,
  key: string,
  value: string,
): IdentifierDraft[] {
  return drafts.map((draft) =>
    draft.key === key ? { ...draft, value } : draft,
  )
}

function schemesOfCountry(country: string | null): IdentifierSchemeKey[] {
  const code = normalizeCountryCode(country)
  if (!code) return []
  const own = IDENTIFIER_SCHEME_KEYS.filter(
    (key) => IDENTIFIER_SCHEMES[key].country === code,
  )
  return EU_MEMBER_STATES.has(code) ? [...own, 'EU_VAT'] : own
}

export function addableIdentifierSchemes({
  country,
  partyKind,
  drafts,
}: {
  country: string | null
  partyKind: PartyKind
  drafts: ReadonlyArray<IdentifierDraft>
}): IdentifierSchemeKey[] {
  const taken = new Set(drafts.map((draft) => draft.scheme))
  const ordered = [
    ...identifierSchemesForParty(country, partyKind),
    ...schemesOfCountry(country),
  ]
  const unique = ordered.filter(
    (scheme, index) =>
      ordered.indexOf(scheme) === index &&
      scheme !== 'UNSPECIFIED' &&
      !taken.has(scheme),
  )
  if (!taken.has('TAX_ID') && !unique.includes('TAX_ID')) {
    unique.push('TAX_ID')
  }
  return unique
}

export function neverCollectIdentifiers(
  country: string | null,
): readonly NeverCollectKey[] {
  return getCountryProfile(country).identifiers.neverCollect
}

export function identifierPrintTargets(
  scheme: IdentifierSchemeKey,
  country: string | null,
  owner: IdentifierOwner,
): IdentifierPrintTarget[] {
  const printing = getCountryProfile(country).printing
  const certificate =
    owner === 'customer'
      ? printing.certificateCustomer
      : printing.certificateLab
  const targets: IdentifierPrintTarget[] = []
  if (printing.invoice.includes(scheme)) targets.push('invoice')
  if (certificate.includes(scheme)) targets.push('certificate')
  return targets
}

const EU_VAT_LOCAL_NAMES: Partial<Record<string, string>> = {
  FR: 'TVA intracommunautaire',
  DE: 'USt-IdNr.',
  AT: 'UID',
  BE: 'BTW / TVA',
  NL: 'btw-id',
  IE: 'VAT number',
  IT: 'Partita IVA',
  ES: 'NIF-IVA',
  PT: 'NIF (IVA)',
  PL: 'NIP UE',
}

export function identifierLocalName(
  scheme: IdentifierSchemeKey,
  country: string | null,
): string {
  if (scheme === 'EU_VAT') {
    const code = normalizeCountryCode(country) ?? ''
    return EU_VAT_LOCAL_NAMES[code] ?? 'VAT'
  }
  return IDENTIFIER_SCHEMES[scheme].localName
}

export function identifierPlaceholder(scheme: IdentifierSchemeKey): string {
  return IDENTIFIER_SCHEMES[scheme].example ?? ''
}

export function identifiersEqual(
  a: ReadonlyArray<IdentifierDraft>,
  b: ReadonlyArray<IdentifierDraft>,
): boolean {
  if (a.length !== b.length) return false
  return a.every((draft, index) => {
    const other = b[index]
    return (
      other !== undefined &&
      draft.scheme === other.scheme &&
      draft.value === other.value &&
      draft.isPrimary === other.isPrimary
    )
  })
}
