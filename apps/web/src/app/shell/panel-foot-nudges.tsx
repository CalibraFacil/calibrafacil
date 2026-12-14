import { SetupFootStrip } from '@/features/dashboard/components/home-setup'
import { PasskeyNudgeBanner } from '@/features/passkeys/components/passkey-nudge-banner'

export function PanelFootNudges({
  organizationId,
  showSetup,
  offline,
}: {
  organizationId: string | null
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
