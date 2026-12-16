import { t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  BILLING_DOCUMENT_EXPORT_STATUS,
  BILLING_DOCUMENT_STATUS,
  RECEIVABLE_INSTALLMENT_STATUS,
  type BillingReadinessStatus,
} from '@calibra-facil/shared'

import { formatFinanceMoney } from '@/lib/finance-formatters'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

const BILLING_READINESS_TONE = {
  READY: 'info',
  BLOCKED: 'critical',
  BILLED: 'neutral',
  SENT: 'ok',
} satisfies Record<BillingReadinessStatus, SignalTone>

export function billingReadinessTone(
  status: BillingReadinessStatus,
): SignalTone {
  return BILLING_READINESS_TONE[status]
}

export function billingDocumentLabel(document: {
  documentNumber: string | null | undefined
  publicId: string
}): string {
  if (document.documentNumber) return document.documentNumber
  const reference = document.publicId.slice(0, 8)
  return t`Rascunho ${reference}`
}

export function billingDocumentToneOf(status: string): SignalTone {
  const known = BILLING_DOCUMENT_STATUS.parse(status)
  return known ? BILLING_DOCUMENT_STATUS.tone(known) : 'neutral'
}

export function installmentToneOf(status: string): SignalTone {
  const known = RECEIVABLE_INSTALLMENT_STATUS.parse(status)
  return known ? RECEIVABLE_INSTALLMENT_STATUS.tone(known) : 'neutral'
}

export function exportStatusToneOf(status: string): SignalTone {
  const known = BILLING_DOCUMENT_EXPORT_STATUS.parse(status)
  return known ? BILLING_DOCUMENT_EXPORT_STATUS.tone(known) : 'neutral'
}

export function Money({
  cents,
  currency,
  tone = 'neutral',
  muted = false,
  className,
}: {
  cents: number
  currency?: string
  tone?: SignalTone
  muted?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        tone !== 'neutral' && STATUS_TONE[tone].text,
        muted && 'text-muted-foreground',
        className,
      )}
    >
      {formatFinanceMoney(cents, currency)}
    </span>
  )
}
