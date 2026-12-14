import { plural, t } from '@lingui/core/macro'
import type {
  DashboardRequestProgress,
  DashboardWorkload,
} from '@calibra-facil/client-runtime'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import type {
  SignalTone,
  StatusGlyph,
} from '@calibra-facil/shared/status-vocabulary'

const REQUEST_AT_RISK_DAYS = 2

export const CUSTOMER_REPLY_AT_RISK_DAYS = 5

export function waitingOnCustomerAtRisk(daysWaiting: number | null): boolean {
  return daysWaiting !== null && daysWaiting >= CUSTOMER_REPLY_AT_RISK_DAYS
}

export function customerReplyRiskHelp(): string {
  const days = CUSTOMER_REPLY_AT_RISK_DAYS
  return t`Em risco: o cliente não responde ao orçamento há ${days} dias ou mais.`
}

const DAY_MS = 86_400_000

export function daysBetweenKeys(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to.slice(0, 10)}T00:00:00Z`) -
      Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) /
      DAY_MS,
  )
}

function inDays(days: number): string {
  if (days === 0) return t`hoje`
  if (days === 1) return t`amanhã`
  return plural(days, {
    0: 'em 0 dias',
    one: 'em # dia',
    other: 'em # dias',
  })
}

export type RequestHealth = {
  tone: SignalTone
  label: string
  reason: string
}

const HEALTH_GLYPH: Record<SignalTone, StatusGlyph> = {
  critical: 'failed',
  warning: 'waiting',
  ok: 'steady',
  info: 'progress',
  neutral: 'planned',
}

export function healthGlyph(tone: SignalTone): StatusGlyph {
  return HEALTH_GLYPH[tone]
}

export function requestHealth(
  request: Pick<
    DashboardRequestProgress,
    'total' | 'done' | 'overdue' | 'requestedDueDate' | 'nextDueDate'
  >,
  today: string,
): RequestHealth {
  const remaining = Math.max(0, request.total - request.done)
  const remainingText = plural(remaining, {
    0: '0 em aberto',
    one: '# em aberto',
    other: '# em aberto',
  })
  if (request.overdue > 0) {
    return {
      tone: 'critical',
      label: t`Atrasada`,
      reason: plural(request.overdue, {
        0: '0 calibrações atrasadas',
        one: '# calibração atrasada',
        other: '# calibrações atrasadas',
      }),
    }
  }
  const requested = request.requestedDueDate
    ? daysBetweenKeys(today, request.requestedDueDate)
    : null
  if (requested !== null && requested < 0) {
    const date = formatCalendarDate(request.requestedDueDate, 'day-month')
    return {
      tone: 'critical',
      label: t`Atrasada`,
      reason: t`prazo do cliente era ${date}, ${remainingText}`,
    }
  }
  const next = request.nextDueDate
    ? daysBetweenKeys(today, request.nextDueDate)
    : null
  const customerFirst =
    requested !== null && (next === null || requested <= next)
  const nearest = customerFirst ? requested : next
  if (nearest === null) {
    return {
      tone: 'neutral',
      label: t`Sem prazo`,
      reason: t`nenhuma calibração com prazo, ${remainingText}`,
    }
  }
  const when = inDays(nearest)
  const deadline = customerFirst
    ? t`prazo do cliente ${when}`
    : t`próximo prazo ${when}`
  if (nearest <= REQUEST_AT_RISK_DAYS) {
    return {
      tone: 'warning',
      label: t`Em risco`,
      reason: t`${deadline}, ${remainingText}`,
    }
  }
  return { tone: 'ok', label: t`No prazo`, reason: deadline }
}

export function progressText(done: number, total: number): string {
  return t`${done} de ${total}`
}

export type MyCalibrationRow = {
  jobId: string
  status: string
  dueDate: string | null
}

export type DayGroup<T> = { key: string; label: string; rows: T[] }

function dayLabel(dueDate: string, today: string): string {
  const days = daysBetweenKeys(today, dueDate)
  if (days === 0) return t`Hoje`
  if (days === 1) return t`Amanhã`
  return formatCalendarDate(dueDate, 'weekday-day-month')
}

export function byDueDate<T extends MyCalibrationRow>(rows: readonly T[]): T[] {
  return [...rows].sort(
    (a, b) =>
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') ||
      a.jobId.localeCompare(b.jobId),
  )
}

export function groupByDay<T extends MyCalibrationRow>(
  rows: readonly T[],
  today: string,
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = []
  for (const row of byDueDate(rows)) {
    const key = row.dueDate?.slice(0, 10) ?? 'none'
    const last = groups[groups.length - 1]
    if (last && last.key === key) {
      last.rows.push(row)
    } else {
      groups.push({
        key,
        label: row.dueDate ? dayLabel(row.dueDate, today) : t`Sem prazo`,
        rows: [row],
      })
    }
  }
  return groups
}

export function withoutNearDeadline<T extends MyCalibrationRow>(
  rows: readonly T[],
  today: string,
  windowDays: number,
): T[] {
  return byDueDate(
    rows.filter(
      (row) =>
        !row.dueDate || daysBetweenKeys(today, row.dueDate) > windowDays - 1,
    ),
  )
}

export type WorkloadBar = {
  date: string
  count: number
  label: string
  weekday: string
  fullLabel: string
  share: number
  today: boolean
}

function weekdayShort(dateKey: string): string {
  return formatCalendarDate(dateKey, 'weekday').replace(/\.$/, '')
}

export function workloadBars(workload: DashboardWorkload): {
  bars: WorkloadBar[]
  overdueShare: number
  max: number
} {
  const max = Math.max(
    1,
    workload.overdue,
    ...workload.days.map((day) => day.count),
  )
  return {
    max,
    overdueShare: workload.overdue / max,
    bars: workload.days.map((day) => ({
      date: day.date,
      count: day.count,
      label: day.date.slice(8, 10),
      weekday: weekdayShort(day.date),
      fullLabel: dayLabel(day.date, workload.today),
      share: day.count / max,
      today: day.date === workload.today,
    })),
  }
}

export function lastDayOfWindow(workload: DashboardWorkload): string | null {
  return workload.days[workload.days.length - 1]?.date ?? null
}

export function sinceText(iso: string | null, now = new Date()): string | null {
  if (!iso) return null
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return null
  const minutes = Math.max(0, Math.floor((now.getTime() - time) / 60_000))
  if (minutes < 1) return t`agora`
  if (minutes < 60)
    return plural(minutes, {
      0: 'há 0 min',
      one: 'há # min',
      other: 'há # min',
    })
  const hours = Math.floor(minutes / 60)
  if (hours < 24)
    return plural(hours, { 0: 'há 0 h', one: 'há # h', other: 'há # h' })
  const days = Math.floor(hours / 24)
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}
