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

/**
 * One row of Entrada: a request or a service order, each keeping its own
 * machine (spec §3.1: a presentation merge, two sources, one queue).
 */
export type IntakeRow = {
  /** `?item=` value: `sol-<id>` or `os-<publicId>`. */
  key: string
  kind: 'request' | 'serviceOrder'
  /** The record's code as shown ("#31", "OS-2026-0187"). */
  code: string
  customer: string
  /** Instrument(s): a name, or "3 instrumentos" for a request. */
  instruments: string
  /** Who has the row now, when the list says it (SO technician). */
  owner: string | null
  status: CalibrationRequestStatus | ServiceOrderStatus
  statusLabel: string
  statusTone: SignalTone
  /**
   * When the row entered its current state, as far as the list row tells:
   * the timestamp of the last step it records (see `requestStageSince`,
   * `serviceOrderStageSince`). Rows sort by it, oldest first.
   */
  since: string
  /** What `since` is, in words ("Enviada", "Orçada"): the age reads "Enviada há 3 dias". */
  sinceLabel: string
  /** A deadline the row already missed (the request's asked-for date), or null. */
  lateBy: string | null
}

/** The step a request's age counts from: its last recorded transition. */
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

/**
 * The step a service order's age counts from. The list row carries only the
 * opening, quote and approval times (no "entered this status at"), so the
 * evaluation stages count from the opening and say so ("Aberta há…").
 */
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

/**
 * The asked-for date when it is already over: the day it names is before
 * today's laboratory day (São Paulo), not the UTC day, so a request due today
 * is not "vencida" from 21:00 on. The day itself is not late.
 */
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

/** Oldest first (the longest wait on top); ties keep a stable order by key. */
export function sortByAge(rows: readonly IntakeRow[]): IntakeRow[] {
  return [...rows].sort((a, b) => {
    const diff = Date.parse(a.since) - Date.parse(b.since)
    return diff !== 0 ? diff : a.key.localeCompare(b.key)
  })
}

/** Whole days between an instant and now (never negative), or null. */
function daysSince(iso: string, now: Date = new Date()): number | null {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return null
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000))
}

/** "há 3 dias", "hoje". */
function formatAgeDays(days: number | null): string {
  if (days === null) return ''
  if (days === 0) return t`hoje`
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}

/** The row's age line: "Enviada há 3 dias". */
export function rowAgeText(row: IntakeRow, now: Date = new Date()): string {
  const age = formatAgeDays(daysSince(row.since, now))
  return age ? `${row.sinceLabel} ${age}` : row.sinceLabel
}

/**
 * The row's status, only when the lane's tab does not already say it: the
 * lane's usual state for that source (its first) goes unsaid, the others
 * ("Em análise", "Orçamento recusado") are written out.
 */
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
