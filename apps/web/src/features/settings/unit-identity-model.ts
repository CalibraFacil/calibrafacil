import type { PartyIdentifierInput } from '@calibra-facil/schemas'
import { normalizeCountryCode } from '@calibra-facil/shared/country'

import {
  addressDraftFromRecord,
  organizationAddressPayload,
  type AddressDraft,
  type OrganizationAddressPayload,
} from '@/shared/country/address-model'
import {
  buildIdentifierSubmission,
  identifiersEqual,
  initialIdentifierDrafts,
  type IdentifierDraft,
} from '@/shared/country/identifiers-model'
import { formValuesEqual } from '@/shared/forms/form-equality'

import type { OrganizationUnit } from './types'

export type UnitIdentityDraft = {
  override: boolean
  country: string | null
  legalName: string
  identifiers: IdentifierDraft[]
  address: AddressDraft
}

export function unitEffectiveCountry(
  draft: Pick<UnitIdentityDraft, 'override' | 'country'>,
  labCountry: string | null,
): string {
  return (draft.override ? draft.country : null) ?? labCountry ?? 'BR'
}

export function createUnitIdentityDraft(
  unit: OrganizationUnit,
  labCountry: string | null,
): UnitIdentityDraft {
  const own = normalizeCountryCode(unit.country ?? null)
  const override = own !== null && own !== (labCountry ?? 'BR')
  const effective = own ?? labCountry ?? 'BR'
  return {
    override,
    country: override ? own : null,
    legalName: unit.legalName ?? '',
    identifiers: initialIdentifierDrafts({
      identifiers: unit.identifiers,
      country: effective,
      partyKind: 'unit',
      legacyValue: effective === 'BR' ? unit.cnpj : null,
    }),
    address: addressDraftFromRecord(unit, effective),
  }
}

export function unitIdentityDirty(
  draft: UnitIdentityDraft,
  baseline: UnitIdentityDraft,
): boolean {
  return (
    draft.override !== baseline.override ||
    draft.country !== baseline.country ||
    draft.legalName !== baseline.legalName ||
    !identifiersEqual(draft.identifiers, baseline.identifiers) ||
    !formValuesEqual(draft.address, baseline.address)
  )
}

export type UnitCalibratingBodyPayload = OrganizationAddressPayload & {
  legalName?: string
  country?: string | null
  identifiers?: PartyIdentifierInput[]
}

export type UnitIdentityResult =
  | { ok: true; calibratingBody: UnitCalibratingBodyPayload }
  | { ok: false; blockedKeys: string[] }

export function buildUnitIdentityPayload(
  draft: UnitIdentityDraft,
  baseline: UnitIdentityDraft,
  labCountry: string | null,
): UnitIdentityResult {
  const country = unitEffectiveCountry(draft, labCountry)
  const baselineCountry = unitEffectiveCountry(baseline, labCountry)
  const calibratingBody: UnitCalibratingBodyPayload =
    organizationAddressPayload(
      draft.address,
      country,
      baseline.address,
      baselineCountry,
    )
  if (draft.legalName.trim() !== baseline.legalName.trim()) {
    calibratingBody.legalName = draft.legalName.trim()
  }
  if (
    draft.override !== baseline.override ||
    draft.country !== baseline.country
  ) {
    calibratingBody.country = draft.override ? draft.country : null
  }
  if (
    country !== baselineCountry ||
    !identifiersEqual(draft.identifiers, baseline.identifiers)
  ) {
    const submission = buildIdentifierSubmission(draft.identifiers, country)
    if (submission.kind === 'identifiers') {
      calibratingBody.identifiers = submission.identifiers
    } else {
      const keys =
        submission.kind === 'blocked'
          ? submission.keys
          : draft.identifiers
              .filter((identifier) => identifier.value.trim())
              .map((identifier) => identifier.key)
      return { ok: false, blockedKeys: keys }
    }
  }
  return { ok: true, calibratingBody }
}
