import { t } from '@lingui/core/macro'

import type {
  CustomerFinancialTimelineDocument,
  FinancialFreshness,
} from '@calibra-facil/shared'
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
} from '@calibra-facil/shared/format'

export function formatTimelineDate(value?: string | null) {
  // A due date is a calendar date (a Postgres date): the day it names.
  return formatCalendarDate(value, 'date', { empty: t`Não informado` })
}

export function customerFinancialTimelineRow(
  document: CustomerFinancialTimelineDocument,
) {
  const paidCents = document.receipts.reduce(
    (sum, receipt) => sum + receipt.amountCents,
    0,
  )
  const fiscalLabel = document.fiscalDocuments[0]?.label ?? null
  const documentNumber = document.documentNumber
  const documentId = document.id

  return {
    title: documentNumber
      ? t`Documento ${documentNumber}`
      : t`Documento #${documentId}`,
    statusLabel: document.label,
    amountLabel: formatMoney(document.totalCents, document.currency),
    dueDateLabel: formatTimelineDate(document.dueDate),
    paidLabel: formatMoney(paidCents, document.currency),
    fiscalLabel,
    evidenceLabel: document.providerEvidence?.label ?? document.freshness.label,
    evidenceReconnectPath: document.providerEvidence?.reconnectPath ?? null,
    evidenceReconnectLabel: document.providerEvidence?.reconnectPath
      ? t`Reconectar`
      : null,
  }
}

export function customerTimelineFreshnessLabel(
  freshness: FinancialFreshness | null,
) {
  if (!freshness) return t`Status local`
  if (!freshness.lastSyncedAt) return freshness.label

  const label = freshness.label
  const syncedAt = formatInstant(freshness.lastSyncedAt, 'date-time')
  return t`${label} em ${syncedAt}`
}
