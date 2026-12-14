import { CORRECTIVE_ACTION_STATUS } from '@calibra-facil/schemas/machines'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { capaStatusTone } from '@/features/quality/labels'
import { STATUS_HELP } from '@/lib/status-help'

export function CapaStatusBadge({
  status,
  appearance = 'pill',
}: {
  status: string
  appearance?: 'pill' | 'plain'
}) {
  const known = CORRECTIVE_ACTION_STATUS.parse(status)
  return (
    <StatusBadge
      appearance={appearance}
      glyph={known ? CORRECTIVE_ACTION_STATUS.glyph(known) : undefined}
      tone={capaStatusTone(status)}
      description={known ? STATUS_HELP.correctiveAction[known] : undefined}
    >
      {known ? CORRECTIVE_ACTION_STATUS.label(known) : status}
    </StatusBadge>
  )
}
