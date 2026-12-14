import { plural, t } from '@lingui/core/macro'

import { JOB_STATUS, type JobStatus } from '@calibra-facil/schemas'
import { getLabCalendarDay } from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate } from '@calibra-facil/shared/format'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { DashboardJob, DashboardStats } from '@/features/dashboard/queries'
import {
  BOARD_COLUMNS,
  OPEN_BOARD_STATUSES,
} from '@/features/jobs/board/board-model'
import { dateOnlyDaysBetween } from '@calibra-facil/shared/calendar-date'

export type PipelineStage = {
  status: JobStatus
  label: string
  tone: SignalTone
  count: number
  share: number
}

const OPEN_STAGES = OPEN_BOARD_STATUSES.map((status) => ({
  status,
  label:
    BOARD_COLUMNS.find((column) => column.statuses.includes(status))?.label ??
    JOB_STATUS.label(status),
}))

const ISSUING_STAGES: ReadonlyArray<JobStatus> = [
  'GENERATING_PDF',
  'RENDER_FAILED',
]

export function buildPipeline(
  breakdown: DashboardStats['statusBreakdown'] | undefined,
  returned: number | undefined,
): {
  stages: PipelineStage[]
  issuing: PipelineStage[]
  open: number
  complete: boolean
} {
  const counts = new Map<string, number>()
  for (const item of breakdown ?? []) counts.set(item.status, item.count)
  if (returned !== undefined) counts.set('REJECTED', returned)

  const open = OPEN_STAGES.reduce(
    (total, stage) => total + (counts.get(stage.status) ?? 0),
    0,
  )

  const stages = OPEN_STAGES.map((stage) => {
    const count = counts.get(stage.status) ?? 0
    return {
      ...stage,
      tone: JOB_STATUS.tone(stage.status),
      count,
      share: open > 0 ? count / open : 0,
    }
  })
  const issuing = ISSUING_STAGES.map((status) => ({
    status,
    label: JOB_STATUS.label(status),
    tone: JOB_STATUS.tone(status),
    count: counts.get(status) ?? 0,
    share: 0,
  }))

  return { stages, issuing, open, complete: returned !== undefined }
}

export function reviewCount(stats: DashboardStats): number {
  return (
    stats.statusBreakdown.find((item) => item.status === 'REVIEW')?.count ?? 0
  )
}

export function dueTodayCount(stats: DashboardStats): number {
  return Math.max(0, stats.dueToday - stats.overdueJobs)
}

export function qualityDecisionsPending(stats: DashboardStats) {
  const parts = {
    nonConformances: stats.nonConformancesAwaitingDisposition,
    capas: stats.capasOverdue,
    controlCharts: stats.spcChartsWithSignals,
    proficiencyPlan: stats.ptPlanOverdue,
  }
  return {
    ...parts,
    total:
      parts.nonConformances +
      parts.capas +
      parts.controlCharts +
      parts.proficiencyPlan,
  }
}

export type TrendPoint = { date: string; approved: number; rejected: number }

export type TrendWindow = 30 | 90

function isoDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

export function buildTrendSeries(
  trend: DashboardStats['calibrationTrend'] | undefined,
  days: TrendWindow,
  today = new Date(),
): TrendPoint[] {
  const byDay = new Map<string, TrendPoint>()
  for (const point of trend ?? []) {
    byDay.set(String(point.date).slice(0, 10), {
      date: String(point.date).slice(0, 10),
      approved: point.approved,
      rejected: point.rejected,
    })
  }

  const series: TrendPoint[] = []
  const labToday = getLabCalendarDay(today)
  const cursor = new Date(
    Date.UTC(labToday.year, labToday.month - 1, labToday.day),
  )
  cursor.setUTCDate(cursor.getUTCDate() - (days - 1))

  for (let index = 0; index < days; index += 1) {
    const key = isoDay(cursor)
    series.push(byDay.get(key) ?? { date: key, approved: 0, rejected: 0 })
    cursor.setUTCDate(cursor.getUTCDate() + 1)
  }

  return series
}

export function sumTrend(series: TrendPoint[]) {
  return series.reduce(
    (totals, point) => ({
      approved: totals.approved + point.approved,
      rejected: totals.rejected + point.rejected,
    }),
    { approved: 0, rejected: 0 },
  )
}

export function daysUntil(dateString: string | null, today = new Date()) {
  if (!dateString) return null
  return dateOnlyDaysBetween(today, new Date(dateString))
}

export function formatDueDate(
  dateString: string | null,
  isOverdue?: boolean | null,
  today = new Date(),
) {
  const difference = daysUntil(dateString, today)
  if (difference === null) return t`Sem prazo`

  if (difference < 0 || isOverdue) {
    const days = Math.max(1, Math.abs(difference))
    return plural(days, {
      0: `Atrasada há ${days} dias`,
      one: `Atrasada há ${days} dia`,
      other: `Atrasada há ${days} dias`,
    })
  }
  if (difference === 0) return t`Hoje`
  if (difference === 1) return t`Amanhã`
  return t`Em ${difference} dias`
}

export function isStandardExpired(
  dateString: string | null,
  today = new Date(),
) {
  if (!dateString) return false
  return dateOnlyDaysBetween(today, new Date(dateString)) < 0
}

export function formatStandardDue(
  dateString: string | null,
  today = new Date(),
) {
  const difference = dateString
    ? dateOnlyDaysBetween(today, new Date(dateString))
    : null
  if (difference === null) return t`Sem vencimento`
  if (difference < 0) return t`Vencido`
  if (difference === 0) return t`Vence hoje`
  if (difference === 1) return t`Vence amanhã`
  return t`Vence em ${difference} dias`
}

export function formatShortDate(dateString: string | null) {
  return formatCalendarDate(dateString, 'day-month')
}

export function jobTitle(job: DashboardJob) {
  return job.assetName ?? job.serviceName ?? job.jobId
}
