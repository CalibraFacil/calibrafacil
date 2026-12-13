/**
 * Document lifecycle timeline — merges the audit trail and payment receipts
 * into one chronological event log (newest first) using the shared Timeline
 * primitive, so it reads like every other timeline in the app.
 */
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  Timeline,
  TimelineConnector,
  TimelineContent,
  TimelineDescription,
  TimelineDot,
  TimelineHeader,
  TimelineTime,
  TimelineItem,
  TimelineTitle,
} from '@/components/ui/timeline'
import { formatFinanceDate } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import type { BillingDocumentDetails } from '@/features/finance/types'

type TimelineEvent = {
  key: string
  timestamp: number
  dateLabel: string
  title: string
  detail: string | null
  amountCents: number | null
  tone: SignalTone
}

// Audit actions arrive namespaced (e.g. "document.issue"); map both the
// namespaced and bare forms to lab-facing pt-BR labels.
const AUDIT_ACTION_LABELS: Record<string, MessageDescriptor> = {
  'document.create': msg`Documento criado`,
  'document.update': msg`Parâmetros atualizados`,
  'document.issue': msg`Documento emitido`,
  'document.export': msg`Exportado para o ERP`,
  'document.void': msg`Documento anulado`,
  'document.receive': msg`Baixa registrada`,
  created: msg`Documento criado`,
  updated: msg`Parâmetros atualizados`,
  issued: msg`Documento emitido`,
  exported: msg`Exportado para o ERP`,
  voided: msg`Documento anulado`,
  received: msg`Baixa registrada`,
}

function auditLabel(action: string): string {
  const label = AUDIT_ACTION_LABELS[action]
  return label ? i18n._(label) : action
}

function auditTone(action: string): SignalTone {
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

const DOT_TONE_CLASS: Record<SignalTone, string> = {
  ok: 'border-success',
  critical: 'border-destructive',
  warning: 'border-warning',
  info: 'border-info',
  neutral: 'border-border',
}

function toTimestamp(value: string): number {
  const parsed = new Date(value).getTime()
  return Number.isNaN(parsed) ? 0 : parsed
}

export function DocumentTimeline({
  audit,
  receipts,
  currency,
}: {
  audit: BillingDocumentDetails['audit']
  receipts: BillingDocumentDetails['receipts']
  currency: string
}) {
  const events: TimelineEvent[] = [
    ...audit.map((entry) => ({
      key: `audit-${entry.id}`,
      timestamp: toTimestamp(entry.performedAt),
      dateLabel: formatFinanceDate(entry.performedAt),
      title: auditLabel(entry.action),
      detail: entry.reason,
      amountCents: null,
      tone: auditTone(entry.action),
    })),
    ...receipts.map((receipt) => ({
      key: `receipt-${receipt.id}`,
      timestamp: toTimestamp(receipt.receivedAt),
      dateLabel: formatFinanceDate(receipt.receivedAt),
      title: t`Baixa registrada`,
      detail: receipt.reference
        ? `${receipt.paymentMethod} · ${receipt.reference}`
        : receipt.paymentMethod,
      amountCents: receipt.amountCents,
      tone: 'ok' as const,
    })),
  ]
  // oxlint-disable-next-line unicorn/no-array-sort -- toSorted needs es2023; this array is freshly constructed so in-place sort is safe.
  events.sort((a, b) => b.timestamp - a.timestamp)

  if (events.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t`Nenhum evento registrado ainda.`}
      </p>
    )
  }

  return (
    <Timeline
      activeIndex={events.length}
      className="[--timeline-dot-size:1rem]"
    >
      {events.map((event) => (
        <TimelineItem key={event.key}>
          <TimelineDot className={DOT_TONE_CLASS[event.tone]} />
          <TimelineConnector />
          <TimelineContent>
            <TimelineHeader className="flex-row flex-wrap items-baseline justify-between gap-x-3">
              <TimelineTitle className="text-sm">{event.title}</TimelineTitle>
              <TimelineTime className="tabular-nums">
                {event.dateLabel}
              </TimelineTime>
            </TimelineHeader>
            {event.detail ? (
              <TimelineDescription>{event.detail}</TimelineDescription>
            ) : null}
            {event.amountCents !== null ? (
              <Money
                cents={event.amountCents}
                currency={currency}
                tone="ok"
                className="mt-0.5 text-sm"
              />
            ) : null}
          </TimelineContent>
        </TimelineItem>
      ))}
    </Timeline>
  )
}
