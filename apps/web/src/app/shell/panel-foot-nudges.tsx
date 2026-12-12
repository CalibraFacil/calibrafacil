import { SetupFootStrip } from '@/features/dashboard/components/home-setup'
import { PasskeyNudgeBanner } from '@/features/passkeys/components/passkey-nudge-banner'

/**
 * The views panel's foot above the unit switcher (spec §2.4, §7.1 #1): the
 * laboratory's setup progress for whoever configures it (owner/admin) and the
 * passkey nudge, each compact and dismissible, instead of cards in the home's
 * main column. Both are cloud reads: nothing shows offline.
 */
export function PanelFootNudges({
  organizationId,
  showSetup,
  offline,
}: {
  organizationId: string | null
  /** Owner/admin only: the steps are settings a manager changes. */
  showSetup: boolean
  offline: boolean
}) {
  if (offline) return null
  return (
    <>
      {showSetup && organizationId ? (
        <SetupFootStrip key={organizationId} organizationId={organizationId} />
      ) : null}
      <PasskeyNudgeBanner variant="foot" />
    </>
  )
}
