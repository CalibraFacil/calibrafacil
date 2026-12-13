import { NFSE_DOCUMENT_STATUS } from '@calibra-facil/schemas'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

/** The pill of an NFS-e record's status; an unknown value shows raw and neutral. */
export function NfseStatusBadge({ status }: { status: string }) {
  const known = NFSE_DOCUMENT_STATUS.parse(status)
  return (
    <StatusBadge tone={known ? NFSE_DOCUMENT_STATUS.tone(known) : 'neutral'}>
      {known ? NFSE_DOCUMENT_STATUS.label(known) : status}
    </StatusBadge>
  )
}
