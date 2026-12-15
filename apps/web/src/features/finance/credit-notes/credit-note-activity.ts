import type { CreditNoteDetails } from '@calibra-facil/contracts'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import { deliveryAuditMeta } from '@/features/finance/einvoice-delivery/display'

import {
  creditNoteAuditLabel,
  creditNoteAuditTone,
} from './credit-note-display'

export function creditNoteActivityEntries(
  audit: CreditNoteDetails['audit'],
): TimelineEvent[] {
  return audit.map((entry) => ({
    id: `audit-${entry.id}`,
    type: 'document',
    title: creditNoteAuditLabel(entry.action),
    at: entry.performedAt,
    tone: creditNoteAuditTone(entry.action),
    quote: entry.reason,
    meta: deliveryAuditMeta(entry.changes) ?? undefined,
  }))
}
