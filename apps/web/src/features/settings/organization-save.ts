import { t } from '@lingui/core/macro'

import {
  buildOrganizationIdentityPayload,
  buildOrganizationIsoPayload,
  type OrganizationIdentityDraft,
  type OrganizationIsoDraft,
} from './organization-model'

type IdentityPayload = ReturnType<typeof buildOrganizationIdentityPayload>
type IsoPayload = ReturnType<typeof buildOrganizationIsoPayload>

type SavedBlock = 'identity' | 'iso'

export type OrganizationSaveOutcome =
  | { status: 'saved'; saved: SavedBlock[] }
  | {
      status: 'failed'
      failed: SavedBlock
      saved: SavedBlock[]
      message: string
    }

export async function saveOrganizationChanges({
  identity,
  iso,
  updateIdentity,
  updateProfile,
}: {
  identity: OrganizationIdentityDraft | null
  iso: OrganizationIsoDraft | null
  updateIdentity: (payload: IdentityPayload) => Promise<void>
  updateProfile: (payload: IsoPayload) => Promise<void>
}): Promise<OrganizationSaveOutcome> {
  const saved: SavedBlock[] = []

  if (identity) {
    try {
      await updateIdentity(buildOrganizationIdentityPayload(identity))
      saved.push('identity')
    } catch (error) {
      return {
        status: 'failed',
        failed: 'identity',
        saved,
        message: reason(error),
      }
    }
  }

  if (iso) {
    try {
      await updateProfile(buildOrganizationIsoPayload(iso))
      saved.push('iso')
    } catch (error) {
      return { status: 'failed', failed: 'iso', saved, message: reason(error) }
    }
  }

  return { status: 'saved', saved }
}

function reason(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : t`Falha ao atualizar organização`
}

export function describeOrganizationSaveFailure(
  outcome: OrganizationSaveOutcome,
): string | null {
  if (outcome.status === 'saved') return null
  if (outcome.failed === 'identity') return outcome.message
  return outcome.saved.includes('identity')
    ? t`O nome e o slug foram salvos, mas os dados do laboratório não: ${{ message: outcome.message }}`
    : outcome.message
}
