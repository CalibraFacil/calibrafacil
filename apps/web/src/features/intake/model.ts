import { plural, t } from '@lingui/core/macro'

import {
  CALIBRATION_REQUEST_STATUS,
  type CalibrationRequestStatus,
} from '@calibra-facil/schemas/machines'
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from '@calibra-facil/shared'
import {
  calendarDateFromKey,
  isCalendarDatePast,
} from '@calibra-facil/shared/calendar-date'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { CalibrationRequestListItem } from '@/features/requests/types'
import type { ServiceOrderListItem } from '@/features/service-orders/types'

import type { IntakeLane } from './lanes'
import { intakeItemKey } from './search-params'

export type IntakeRow = {
  key: string
  kind: 'request' | 'serviceOrder'
  code: string
  customer: string
  instruments: string
  owner: string | null
  status: CalibrationRequestStatus | ServiceOrderStatus
  statusLabel: string
  statusTone: SignalTone
  since: string
  sinceLabel: string
  lateBy: string | null
}

function requestStageSince(row: CalibrationRequestListItem): {
  at: string
  label: string
} {
  switch (row.status) {
    case 'UNDER_REVIEW':
      return { at: row.reviewedAt ?? row.submittedAt, label: t`Em análise` }
    case 'APPROVED':
      return { at: row.approvedAt ?? row.submittedAt, label: t`Aprovada` }
    default:
      return {
        at: row.submittedAt,
        label: t({ message: 'Enviada', context: 'request submitted' }),
      }
  }
}

function serviceOrderStageSince(row: ServiceOrderListItem): {
  at: string
  label: string
} {
  switch (row.status) {
    case 'awaiting_quote_approval':
    case 'quote_rejected':
      return row.quotedAt
        ? { at: row.quotedAt, label: t`Orçada` }
        : {
            at: row.openedAt,
            label: t({ message: 'Aberta', context: 'opened (age prefix)' }),
          }
    case 'quote_approved':
    case 'awaiting_calibration':
      return row.approvedAt
        ? { at: row.approvedAt, label: t`Aprovada` }
        : {
            at: row.openedAt,
            label: t({ message: 'Aberta', context: 'opened (age prefix)' }),
          }
    default:
      return {
        at: row.openedAt,
        label: t({ message: 'Aberta', context: 'opened (age prefix)' }),
      }
  }
}

function missedDueDate(dueDate: string | null, now: Date): string | null {
  const key = dueDate?.slice(0, 10) ?? null
  if (key === null) return null
  const day = calendarDateFromKey(key)
  return day !== null && isCalendarDatePast(day, now) ? key : null
}

export function requestToRow(
  row: CalibrationRequestListItem,
  now: Date = new Date(),
): IntakeRow {
  const since = requestStageSince(row)
  return {
    key: intakeItemKey({ kind: 'request', id: String(row.id) }),
    kind: 'request',
    code: `#${row.id}`,
    customer: row.customerName,
    instruments: plural(
      { itemCount: row.itemCount },
      {
        0: '0 instrumentos',
        one: '# instrumento',
        other: '# instrumentos',
      },
    ),
    owner: null,
    status: row.status,
    statusLabel: CALIBRATION_REQUEST_STATUS.label(row.status),
    statusTone: CALIBRATION_REQUEST_STATUS.tone(row.status),
    since: since.at,
    sinceLabel: since.label,
    lateBy: missedDueDate(row.requestedDueDate ?? null, now),
  }
}

export function serviceOrderToRow(row: ServiceOrderListItem): IntakeRow {
  const since = serviceOrderStageSince(row)
  return {
    key: intakeItemKey({ kind: 'serviceOrder', publicId: row.publicId }),
    kind: 'serviceOrder',
    code: row.serviceOrderNumber,
    customer: row.customerName,
    instruments: row.assetName,
    owner: row.responsibleTechnicianName,
    status: row.status,
    statusLabel: SERVICE_ORDER_STATUS.label(row.status),
    statusTone: SERVICE_ORDER_STATUS.tone(row.status),
    since: since.at,
    sinceLabel: since.label,
    lateBy: null,
  }
}

export function sortByAge(rows: readonly IntakeRow[]): IntakeRow[] {
  return [...rows].sort((a, b) => {
    const diff = Date.parse(a.since) - Date.parse(b.since)
    return diff !== 0 ? diff : a.key.localeCompare(b.key)
  })
}

function daysSince(iso: string, now: Date = new Date()): number | null {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return null
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000))
}

function formatAgeDays(days: number | null): string {
  if (days === null) return ''
  if (days === 0) return t`hoje`
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}

export function rowAgeText(row: IntakeRow, now: Date = new Date()): string {
  const age = formatAgeDays(daysSince(row.since, now))
  return age ? `${row.sinceLabel} ${age}` : row.sinceLabel
}

export function rowStatusInLane(
  row: IntakeRow,
  lane: IntakeLane,
): string | null {
  const usual =
    row.kind === 'request'
      ? lane.requestStatuses[0]
      : lane.serviceOrderStatuses[0]
  return row.status === usual ? null : row.statusLabel
}
