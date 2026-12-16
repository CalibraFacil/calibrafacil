import type { OrganizationProfileResponse } from '@calibra-facil/contracts'
import type { PartyIdentifierInput } from '@calibra-facil/schemas'
import {
  getCountryProfile,
  hiddenModulesForCountry,
  normalizeCountryCode,
  type CountryModule,
} from '@calibra-facil/shared/country'

import { labUsesAllModules } from '@/hooks/use-lab-country'
import {
  addressDraftFromRecord,
  organizationAddressPayload,
  type AddressDraft,
  type AddressRecord,
  type OrganizationAddressPayload,
} from '@/shared/country/address-model'
import {
  buildIdentifierSubmission,
  identifiersEqual,
  initialIdentifierDrafts,
  type IdentifierDraft,
} from '@/shared/country/identifiers-model'
import { formValuesEqual } from '@/shared/forms/form-equality'

export type LabIdentitySource = AddressRecord & {
  country?: string | null
}

export type LabIdentityDraft = {
  country: string | null
  identifiers: IdentifierDraft[]
  address: AddressDraft
}

export function createLabIdentityDraft(
  organization: LabIdentitySource,
  profile: OrganizationProfileResponse | null,
): LabIdentityDraft {
  const country = normalizeCountryCode(
    profile?.country ?? organization.country ?? null,
  )
  return {
    country,
    identifiers: initialIdentifierDrafts({
      identifiers: profile?.identifiers,
      country: country ?? 'BR',
      partyKind: 'lab',
    }),
    address: addressDraftFromRecord(
      profile ? { ...organization, ...profile } : organization,
    ),
  }
}

export function labIdentityDirty(
  draft: LabIdentityDraft,
  baseline: LabIdentityDraft,
): boolean {
  return (
    draft.country !== baseline.country ||
    !identifiersEqual(draft.identifiers, baseline.identifiers) ||
    !formValuesEqual(draft.address, baseline.address)
  )
}

export type LabIdentityPayload = OrganizationAddressPayload & {
  country?: string
  confirmCountry?: boolean
  identifiers?: PartyIdentifierInput[]
}

export type LabIdentityPayloadResult =
  | { ok: true; payload: LabIdentityPayload }
  | { ok: false; blockedKeys: string[] }

export function buildLabIdentityPayload(
  draft: LabIdentityDraft,
  baseline: LabIdentityDraft,
): LabIdentityPayloadResult {
  const payload: LabIdentityPayload = organizationAddressPayload(
    draft.address,
    draft.country,
    baseline.address,
    baseline.country,
  )
  const countryChanged = draft.country !== baseline.country
  if (countryChanged && draft.country) {
    payload.country = draft.country
    payload.confirmCountry = true
  }
  if (
    countryChanged ||
    !identifiersEqual(draft.identifiers, baseline.identifiers)
  ) {
    const submission = buildIdentifierSubmission(
      draft.identifiers,
      draft.country ?? 'BR',
    )
    if (submission.kind === 'blocked') {
      return { ok: false, blockedKeys: submission.keys }
    }
    payload.identifiers = submission.identifiers
  }
  return { ok: true, payload }
}

export function mergeProfilePayload<TBase extends object>(
  base: TBase,
  identity: LabIdentityPayload,
) {
  return { ...base, ...identity }
}

export type RegionDefaults = {
  currency: string
  timeZone: string
  timeZones: readonly string[]
  paper: 'A4' | 'Letter'
  certificateLanguage: ReturnType<
    typeof getCountryProfile
  >['defaults']['certificateLanguage']
}

export function regionDefaults(country: string | null): RegionDefaults {
  const defaults = getCountryProfile(country ?? 'BR').defaults
  return {
    currency: defaults.currency,
    timeZone: defaults.timeZones[0] ?? 'UTC',
    timeZones: defaults.timeZones,
    paper: defaults.paper,
    certificateLanguage: defaults.certificateLanguage,
  }
}

export function timeZoneFitsCountry(
  timeZone: string,
  country: string | null,
): boolean {
  return regionDefaults(country).timeZones.includes(timeZone)
}

export function hiddenModulesAfterCountryChange(
  country: string | null,
): CountryModule[] {
  return labUsesAllModules(country) ? [] : hiddenModulesForCountry(country)
}
