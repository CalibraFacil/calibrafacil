import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import { formatFinanceDate } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import type { BillingDocumentDetails } from '@/features/finance/types'
import {
  deliveryAuditLabel,
  deliveryAuditMeta,
  deliveryAuditTone,
} from '@/features/finance/einvoice-delivery/display'

const AUDIT_ACTION_LABELS: Record<string, MessageDescriptor> = {
  'document.create': msg`Documento criado`,
  'document.update': msg`Parâmetros atualizados`,
  'document.issue': msg`Documento emitido`,
  'document.export': msg`Exportado para o ERP`,
  'document.void': msg`Documento anulado`,
  'document.receive': msg`Baixa registrada`,
  'document.credit_note_create': msg`Nota de crédito criada`,
  'document.credit_note_issue': msg`Nota de crédito emitida`,
  'document.credit_note_void': msg`Nota de crédito anulada`,
  'document.credit_note_discard': msg`Rascunho de nota de crédito descartado`,
  created: msg`Documento criado`,
  updated: msg`Parâmetros atualizados`,
  issued: msg`Documento emitido`,
  exported: msg`Exportado para o ERP`,
  voided: msg`Documento anulado`,
  received: msg`Baixa registrada`,
}

function auditLabel(action: string): string {
  const label = AUDIT_ACTION_LABELS[action]
  return label ? i18n._(label) : (deliveryAuditLabel(action) ?? action)
}

function auditTone(action: string): SignalTone {
  const delivery = deliveryAuditTone(action)
  if (delivery) return delivery
  if (action.endsWith('void') || action === 'voided') return 'critical'
  if (action.endsWith('receive') || action === 'received') return 'ok'
  if (
    action.endsWith('issue') ||
    action.endsWith('export') ||
    action === 'issued' ||
    action === 'exported'
  ) {
    return 'info'
  }
  return 'neutral'
}

function dateOnlyLabel(value: string): string | undefined {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? formatFinanceDate(value)
    : undefined
}

export function documentActivityEntries({
  audit,
  receipts,
  currency,
}: {
  audit: BillingDocumentDetails['audit']
  receipts: BillingDocumentDetails['receipts']
  currency: string
}): TimelineEvent[] {
  return [
    ...audit.map(
      (entry): TimelineEvent => ({
        id: `audit-${entry.id}`,
        type: 'document',
        title: auditLabel(entry.action),
        at: entry.performedAt,
        timeLabel: dateOnlyLabel(entry.performedAt),
        tone: auditTone(entry.action),
        quote: entry.reason,
        meta: deliveryAuditMeta(entry.changes) ?? undefined,
      }),
    ),
    ...receipts.map(
      (receipt): TimelineEvent => ({
        id: `receipt-${receipt.id}`,
        type: 'status',
        title: t`Baixa registrada`,
        at: receipt.receivedAt,
        timeLabel: dateOnlyLabel(receipt.receivedAt),
        tone: 'ok',
        meta: (
          <>
            <Money cents={receipt.amountCents} currency={currency} tone="ok" />
            {' · '}
            {receipt.reference
              ? `${receipt.paymentMethod} · ${receipt.reference}`
              : receipt.paymentMethod}
          </>
        ),
      }),
    ),
  ]
}
