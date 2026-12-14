import type {
  PartyIdentifier,
  PartyIdentifierInput,
} from '@calibra-facil/schemas'
import {
  IDENTIFIER_SCHEMES,
  checkIdentifier,
  detectBrazilianTaxIdScheme,
  getCountryProfile,
  identifierSchemesForParty,
  inferPartyCountry,
  normalizeCountryCode,
  type AddressFieldKey,
  type IdentifierSchemeKey,
} from '@calibra-facil/shared/country'

import {
  addressDraftFromRecord,
  customerAddressPayload,
  removedAddressFields,
  type AddressDraft,
  type AddressRecord,
} from '@/shared/country/address-model'
import {
  buildIdentifierSubmission,
  draftsFromIdentifiers,
  newIdentifierDraft,
  type IdentifierDraft,
} from '@/shared/country/identifiers-model'

export type CustomerKind = 'company' | 'person'

export type CustomerPartyDraft = {
  country: string
  countrySuggested: boolean
  kind: CustomerKind
  taxId: string
  identifiersByCountry: Record<string, IdentifierDraft[]>
  address: AddressDraft
}

export function usesBrazilianTaxIdField(country: string | null): boolean {
  return normalizeCountryCode(country) === 'BR'
}

function partyKindOf(kind: CustomerKind): 'customerPerson' | 'customerCompany' {
  return kind === 'person' ? 'customerPerson' : 'customerCompany'
}

export function defaultIdentifiers(
  country: string,
  kind: CustomerKind,
): IdentifierDraft[] {
  const primary = identifierSchemesForParty(country, partyKindOf(kind))[0]
  return primary ? [newIdentifierDraft(primary, '', true)] : []
}

function schemeBelongsTo(
  scheme: IdentifierSchemeKey,
  country: string,
): boolean {
  const owner = IDENTIFIER_SCHEMES[scheme].country
  return owner === null || owner === country
}

function inferKind(
  country: string,
  identifiers: ReadonlyArray<IdentifierDraft>,
): CustomerKind {
  const primary = identifiers.find((draft) => draft.isPrimary) ?? identifiers[0]
  if (!primary) return 'company'
  const profile = getCountryProfile(country).identifiers
  return profile.customerPerson.includes(primary.scheme) &&
    !profile.customerCompany.includes(primary.scheme)
    ? 'person'
    : 'company'
}

export type CustomerPartySource = {
  country?: string | null
  taxId?: string | null
  identifiers?: ReadonlyArray<PartyIdentifier> | null
  address?: AddressRecord | null
}

export function createCustomerPartyDraft(
  customer: CustomerPartySource | null,
  labCountry: string | null,
): CustomerPartyDraft {
  const saved = normalizeCountryCode(customer?.country ?? null)
  const inferred = customer
    ? inferPartyCountry({
        taxId: customer.taxId ?? null,
        cep: customer.address?.cep ?? customer.address?.postalCode ?? null,
      })
    : null
  const country = saved ?? inferred ?? normalizeCountryCode(labCountry) ?? 'BR'
  const rows = draftsFromIdentifiers(customer?.identifiers)
  const ownRows = rows.filter((draft) => schemeBelongsTo(draft.scheme, country))
  const brazilian = usesBrazilianTaxIdField(country)
  const kind = brazilian
    ? detectBrazilianTaxIdScheme(customer?.taxId) === 'BR_CPF'
      ? 'person'
      : 'company'
    : inferKind(country, ownRows)
  const legacyTaxId = (customer?.taxId ?? '').trim()
  const identifiers =
    ownRows.length > 0
      ? ownRows
      : !brazilian && legacyTaxId
        ? [
            {
              ...newIdentifierDraft('TAX_ID', legacyTaxId, true),
              savedValue: legacyTaxId,
            },
          ]
        : defaultIdentifiers(country, kind)
  return {
    country,
    countrySuggested: customer !== null && saved === null,
    kind,
    taxId: brazilian ? legacyTaxId : '',
    identifiersByCountry: brazilian ? {} : { [country]: identifiers },
    address: addressDraftFromRecord(customer?.address ?? null, country),
  }
}

export function currentIdentifiers(
  draft: CustomerPartyDraft,
): IdentifierDraft[] {
  return (
    draft.identifiersByCountry[draft.country] ??
    defaultIdentifiers(draft.country, draft.kind)
  )
}

export function withCountry(
  draft: CustomerPartyDraft,
  country: string,
): CustomerPartyDraft {
  const code = normalizeCountryCode(country) ?? draft.country
  if (code === draft.country) return draft
  const identifiersByCountry =
    usesBrazilianTaxIdField(code) || draft.identifiersByCountry[code]
      ? draft.identifiersByCountry
      : {
          ...draft.identifiersByCountry,
          [code]: defaultIdentifiers(code, draft.kind),
        }
  return {
    ...draft,
    country: code,
    countrySuggested: false,
    identifiersByCountry,
  }
}

export function withKind(
  draft: CustomerPartyDraft,
  kind: CustomerKind,
): CustomerPartyDraft {
  if (kind === draft.kind) return draft
  const current = currentIdentifiers(draft)
  const untouched = current.every((identifier) => !identifier.value.trim())
  return {
    ...draft,
    kind,
    identifiersByCountry: usesBrazilianTaxIdField(draft.country)
      ? draft.identifiersByCountry
      : {
          ...draft.identifiersByCountry,
          [draft.country]: untouched
            ? defaultIdentifiers(draft.country, kind)
            : current,
        },
  }
}

export function withIdentifiers(
  draft: CustomerPartyDraft,
  identifiers: IdentifierDraft[],
): CustomerPartyDraft {
  return {
    ...draft,
    identifiersByCountry: {
      ...draft.identifiersByCountry,
      [draft.country]: identifiers,
    },
  }
}

export type RemovedPartyField =
  | { kind: 'taxId'; value: string }
  | {
      kind: 'identifier'
      scheme: IdentifierSchemeKey
      country: string
      value: string
    }
  | { kind: 'address'; key: AddressFieldKey; value: string }

export function removedPartyFields(
  draft: CustomerPartyDraft,
): RemovedPartyField[] {
  const removed: RemovedPartyField[] = []
  if (!usesBrazilianTaxIdField(draft.country) && draft.taxId.trim()) {
    removed.push({ kind: 'taxId', value: draft.taxId.trim() })
  }
  for (const [country, identifiers] of Object.entries(
    draft.identifiersByCountry,
  )) {
    if (country === draft.country) continue
    for (const identifier of identifiers) {
      if (identifier.value.trim()) {
        removed.push({
          kind: 'identifier',
          scheme: identifier.scheme,
          country,
          value: identifier.value.trim(),
        })
      }
    }
  }
  for (const field of removedAddressFields(draft.address, draft.country)) {
    removed.push({ kind: 'address', key: field.key, value: field.value })
  }
  return removed
}

export type CustomerPartyPayload = {
  country: string
  taxId?: string
  identifiers?: PartyIdentifierInput[]
  address?: ReturnType<typeof customerAddressPayload>
}

export type CustomerPartyResult =
  | { ok: true; payload: CustomerPartyPayload }
  | { ok: false; blockedKeys: string[] }

export function buildCustomerPartyPayload(
  draft: CustomerPartyDraft,
  { hadIdentifiers = false }: { hadIdentifiers?: boolean } = {},
): CustomerPartyResult {
  const address = customerAddressPayload(draft.address, draft.country)
  const base: CustomerPartyPayload = {
    country: draft.country,
    ...(address ? { address } : {}),
  }
  if (usesBrazilianTaxIdField(draft.country)) {
    const taxId = draft.taxId.trim()
    if (!taxId) {
      return {
        ok: true,
        payload: hadIdentifiers ? { ...base, identifiers: [] } : base,
      }
    }
    const scheme = detectBrazilianTaxIdScheme(taxId)
    const check = scheme ? checkIdentifier(scheme, taxId) : null
    if (scheme && check && !check.blocking) {
      return {
        ok: true,
        payload: {
          ...base,
          taxId,
          identifiers: [{ scheme, value: check.value, isPrimary: true }],
        },
      }
    }
    return { ok: true, payload: { ...base, taxId } }
  }
  const submission = buildIdentifierSubmission(
    currentIdentifiers(draft),
    draft.country,
  )
  if (submission.kind === 'blocked') {
    return { ok: false, blockedKeys: submission.keys }
  }
  if (submission.kind === 'legacy') {
    return { ok: true, payload: { ...base, taxId: submission.value } }
  }
  if (submission.identifiers.length === 0 && !hadIdentifiers) {
    return { ok: true, payload: base }
  }
  return { ok: true, payload: { ...base, identifiers: submission.identifiers } }
}
