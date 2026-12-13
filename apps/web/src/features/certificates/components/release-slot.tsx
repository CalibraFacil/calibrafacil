import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Button } from '@calibra-facil/ui/button'

import { usePeekCan } from '@/components/list/peek-access'
import { CertificateReleaseControl } from '@/features/finance/certificate-release'

/**
 * Where a certificate shows its release to the customer. The release read
 * (`GET /api/finance/certificate-releases/:id`) answers 404 until the release
 * is calculated and recomputes it server-side, so it runs only where the
 * release is the point and for a role that may read it (`financial:read`):
 *
 * - `auto`: the certificate's open peek (`active` false while the peek is
 *   closed, so neither a hover nor a prefetch reads it);
 * - `on-demand`: the certificate's record: the read waits for the user to
 *   ask ("Ver liberação ao cliente", or `triggerLabel`), so opening the page
 *   fires no request that can answer 404.
 */
export function CertificateReleaseSlot({
  calibrationJobId,
  jobStatus,
  mode,
  active = true,
  triggerLabel = t`Ver liberação ao cliente`,
}: {
  calibrationJobId: number
  jobStatus: string
  mode: 'auto' | 'on-demand'
  active?: boolean
  /** The on-demand button's label. */
  triggerLabel?: string
}) {
  const can = usePeekCan()
  const [requested, setRequested] = useState(false)
  const issued = jobStatus === 'APPROVED' || jobStatus === 'SUPERSEDED'
  if (!issued || !active || !can({ financial: ['read'] })) return null
  if (mode === 'on-demand' && !requested) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="w-fit"
        onClick={() => setRequested(true)}
      >
        {triggerLabel}
      </Button>
    )
  }
  return (
    <CertificateReleaseControl
      calibrationJobId={calibrationJobId}
      jobStatus={jobStatus}
    />
  )
}
