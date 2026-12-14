import { t } from '@lingui/core/macro'

import { LOCAL_RECORD_SYNC_STATE } from '@calibra-facil/schemas'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

type SyncStateBadgeProps = {
  syncState?: string | null
}

export function SyncStateBadge({ syncState }: SyncStateBadgeProps) {
  if (!syncState || syncState === 'synced') return null

  const known = LOCAL_RECORD_SYNC_STATE.parse(syncState) ?? 'pending'

  return (
    <StatusBadge
      tone={LOCAL_RECORD_SYNC_STATE.tone(known)}
      className="w-fit"
      title={t`Alteração local aguardando sincronização`}
    >
      {LOCAL_RECORD_SYNC_STATE.label(known)}
    </StatusBadge>
  )
}
