import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Button } from '@calibra-facil/ui/button'

import { usePeekCan } from '@/components/list/peek-access'
import { CertificateReleaseControl } from '@/features/finance/certificate-release'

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
