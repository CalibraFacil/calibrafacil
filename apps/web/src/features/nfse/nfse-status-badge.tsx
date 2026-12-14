import { NFSE_DOCUMENT_STATUS } from '@calibra-facil/schemas'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { statusDescription } from './forms'

export function NfseStatusBadge({ status }: { status: string }) {
  const known = NFSE_DOCUMENT_STATUS.parse(status)
  return (
    <StatusBadge
      tone={known ? NFSE_DOCUMENT_STATUS.tone(known) : 'neutral'}
      glyph={known ? NFSE_DOCUMENT_STATUS.glyph(known) : undefined}
      description={known ? statusDescription(known) : undefined}
    >
      {known ? NFSE_DOCUMENT_STATUS.label(known) : status}
    </StatusBadge>
  )
}
