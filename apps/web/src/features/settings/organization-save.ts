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
      /** The block that threw. */
      failed: SavedBlock
      /** What reached the server before it did (the identity, at most). */
      saved: SavedBlock[]
      message: string
    }

/**
 * Saves the organization form. Identity and the laboratory profile are written
 * by different routes, so only the blocks that changed are sent, identity
 * first; if the identity is refused the profile is not attempted (the user
 * fixes the name and saves again, nothing was half-applied). When the identity
 * went through and the profile did not, the outcome says so, so the caller can
 * tell the user what is saved and what is not.
 */
export async function saveOrganizationChanges({
  identity,
  iso,
  updateIdentity,
  updateProfile,
}: {
  /** The identity draft when it changed, otherwise `null`. */
  identity: OrganizationIdentityDraft | null
  /** The profile draft when it changed, otherwise `null`. */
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

/**
 * The failure toast, naming what was and was not saved. A partial save (the
 * name went through, the laboratory data did not) must not read as "nothing
 * happened": the baseline already moved to the saved name.
 */
export function describeOrganizationSaveFailure(
  outcome: OrganizationSaveOutcome,
): string | null {
  if (outcome.status === 'saved') return null
  if (outcome.failed === 'identity') return outcome.message
  return outcome.saved.includes('identity')
    ? t`O nome e o slug foram salvos, mas os dados do laboratório não: ${{ message: outcome.message }}`
    : outcome.message
}
