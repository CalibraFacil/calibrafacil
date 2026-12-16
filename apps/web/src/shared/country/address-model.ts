import {
  checkPostalCode,
  findSubdivision,
  getAddressFormat,
  normalizeCountryCode,
  type AddressFieldKey,
  type AddressFormat,
  type PostalAddress,
} from '@calibra-facil/shared/country'

export type AddressDraft = {
  street: string
  number: string
  unit: string
  complement: string
  locality: string
  city: string
  cityCode: string
  subdivision: string
  postalCode: string
}

export const EMPTY_ADDRESS_DRAFT: AddressDraft = {
  street: '',
  number: '',
  unit: '',
  complement: '',
  locality: '',
  city: '',
  cityCode: '',
  subdivision: '',
  postalCode: '',
}

export type AddressRecord = {
  street?: string | null
  number?: string | null
  complement?: string | null
  city?: string | null
  unit?: string | null
  unitDetail?: string | null
  locality?: string | null
  cityCode?: string | null
  subdivision?: string | null
  postalCode?: string | null
}

function text(value: string | null | undefined): string {
  return (value ?? '').trim()
}

export function addressDraftFromRecord(
  record: AddressRecord | null | undefined,
): AddressDraft {
  if (!record) return EMPTY_ADDRESS_DRAFT
  return {
    street: text(record.street),
    number: text(record.number),
    unit: text(record.unit ?? record.unitDetail),
    complement: text(record.complement),
    locality: text(record.locality),
    city: text(record.city),
    cityCode: text(record.cityCode),
    subdivision: text(record.subdivision),
    postalCode: text(record.postalCode),
  }
}

export function addressFieldKeys(format: AddressFormat): AddressFieldKey[] {
  return format.fields.map((field) => field.key)
}

export function isAddressFieldRequired(
  format: AddressFormat,
  key: AddressFieldKey,
): boolean {
  return format.fields.some((field) => field.key === key && field.required)
}

export function addressDraftIsEmpty(draft: AddressDraft): boolean {
  return Object.values(draft).every((value) => !value.trim())
}

export function postalAddressFromDraft(
  draft: AddressDraft,
  country: string | null,
): PostalAddress {
  const code = normalizeCountryCode(country) ?? undefined
  const format = getAddressFormat(code)
  const shown = new Set(addressFieldKeys(format))
  const keep = (key: AddressFieldKey, value: string) =>
    shown.has(key) && value.trim() ? value.trim() : undefined
  const postalCode = keep('postalCode', draft.postalCode)
  return stripUndefined({
    country: code,
    street: keep('street', draft.street),
    number: keep('number', draft.number),
    unit: keep('unit', draft.unit),
    complement: keep('complement', draft.complement),
    locality: keep('locality', draft.locality),
    city: keep('city', draft.city),
    cityCode:
      format.cityCode && draft.cityCode.trim()
        ? draft.cityCode.trim()
        : undefined,
    subdivision: subdivisionBelongsTo(draft.subdivision, code ?? null)
      ? keep('subdivision', draft.subdivision)
      : undefined,
    postalCode: postalCode
      ? checkPostalCode(code, postalCode).normalized
      : undefined,
  })
}

function stripUndefined(address: PostalAddress): PostalAddress {
  const result: PostalAddress = {}
  for (const [key, value] of Object.entries(address)) {
    if (value !== undefined) Object.assign(result, { [key]: value })
  }
  return result
}

export type OrganizationAddressPayload = {
  street?: string
  number?: string
  complement?: string
  city?: string
  postalCode?: string
  subdivision?: string
  locality?: string
  cityCode?: string
  unitDetail?: string
}

function flatAddress(
  draft: AddressDraft,
  country: string | null,
): Record<keyof OrganizationAddressPayload, string> {
  const postal = postalAddressFromDraft(draft, country)
  return {
    street: postal.street ?? '',
    number: postal.number ?? '',
    complement: postal.complement ?? '',
    city: postal.city ?? '',
    postalCode: postal.postalCode ?? '',
    subdivision: postal.subdivision ?? '',
    locality: postal.locality ?? '',
    cityCode: draft.cityCode.trim(),
    unitDetail: postal.unit ?? '',
  }
}

export function organizationAddressPayload(
  draft: AddressDraft,
  country: string | null,
  baseline: AddressDraft,
  baselineCountry: string | null,
): OrganizationAddressPayload {
  const next = flatAddress(draft, country)
  const before = flatAddress(baseline, baselineCountry)
  const payload: OrganizationAddressPayload = {}
  for (const key of ADDRESS_PAYLOAD_KEYS) {
    const value = next[key]
    if (value) payload[key] = value
    else if (before[key]) payload[key] = ''
  }
  return payload
}

const ADDRESS_PAYLOAD_KEYS = [
  'street',
  'number',
  'complement',
  'city',
  'postalCode',
  'subdivision',
  'locality',
  'cityCode',
  'unitDetail',
] as const satisfies ReadonlyArray<keyof OrganizationAddressPayload>

export function customerAddressPayload(
  draft: AddressDraft,
  country: string | null,
) {
  if (addressDraftIsEmpty(draft)) return undefined
  return stripUndefinedRecord(postalAddressFromDraft(draft, country))
}

function stripUndefinedRecord<T extends Record<string, string | undefined>>(
  record: T,
): { [Key in keyof T]?: string } {
  const result: { [Key in keyof T]?: string } = {}
  for (const key of Object.keys(record)) {
    const value = record[key]
    if (value !== undefined && value !== '')
      Object.assign(result, { [key]: value })
  }
  return result
}

export function postalCodeWarning(
  draft: AddressDraft,
  country: string | null,
): boolean {
  if (!draft.postalCode.trim()) return false
  return !checkPostalCode(country, draft.postalCode).ok
}

export type RemovedField = { key: AddressFieldKey; value: string }

export function removedAddressFields(
  draft: AddressDraft,
  country: string | null,
): RemovedField[] {
  const shown = new Set(addressFieldKeys(getAddressFormat(country)))
  const keys: AddressFieldKey[] = [
    'street',
    'number',
    'unit',
    'complement',
    'locality',
    'city',
    'subdivision',
    'postalCode',
  ]
  return keys
    .filter(
      (key) =>
        draft[key].trim() &&
        (!shown.has(key) ||
          (key === 'subdivision' &&
            !subdivisionBelongsTo(draft.subdivision, country))),
    )
    .map((key) => ({ key, value: draft[key].trim() }))
}

export function subdivisionBelongsTo(
  subdivision: string,
  country: string | null,
): boolean {
  const code = normalizeCountryCode(country)
  if (!subdivision.trim() || !code) return true
  const format = getAddressFormat(code)
  if (!format.subdivision || format.subdivision.options.length === 0) {
    return true
  }
  return findSubdivision(code, subdivision) !== null
}
