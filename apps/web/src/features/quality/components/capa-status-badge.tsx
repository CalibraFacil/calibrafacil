import { CORRECTIVE_ACTION_STATUS } from '@calibra-facil/schemas/machines'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { capaStatusTone } from '@/features/quality/labels'
import { STATUS_HELP } from '@/lib/status-help'

export function CapaStatusBadge({ status }: { status: string }) {
  const known = CORRECTIVE_ACTION_STATUS.parse(status)
  return (
    <StatusBadge
      tone={capaStatusTone(status)}
      description={known ? STATUS_HELP.correctiveAction[known] : undefined}
    >
      {known ? CORRECTIVE_ACTION_STATUS.label(known) : status}
    </StatusBadge>
  )
}
