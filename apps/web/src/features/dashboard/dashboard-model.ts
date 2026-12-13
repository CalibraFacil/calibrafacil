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

/**
 * Pure view-model for the lab dashboard. Everything the page renders is derived
 * here from the `/api/dashboard/stats` aggregate so the instrument cluster keeps
 * a fixed shape: every stage and every signal is always present, and a healthy
 * lab reads as an `ok` zero rather than as a missing panel.
 */

// — Pipeline —

export type PipelineStage = {
  status: JobStatus
  /** The board's column name for an open state, else the status label. */
  label: string
  /** The status vocabulary's tone: the bar, its legend and the badges agree. */
  tone: SignalTone
  count: number
  /** Share of open work, 0–1 (0 for the issuing states, outside the base). */
  share: number
}

/**
 * The open work is what the board counts as open (`OPEN_BOARD_STATUSES`:
 * Rascunho, Em execução, Em revisão, Devolvidas), so the home's "Em aberto"
 * and the board's "N em aberto" are one number. The issuing states follow
 * the approval: listed, never part of the base.
 */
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
  /**
   * The returned calibrations (REJECTED), from the jobs list's own total: the
   * aggregate's breakdown holds only the in-flight states, so it never has
   * them. Unknown (`undefined`) while that count loads.
   */
  returned: number | undefined,
): {
  stages: PipelineStage[]
  issuing: PipelineStage[]
  open: number
  /** False until the returned count is known: `open` would be short. */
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

// — Shared counts (dashboard and sidebar read the same numbers) —

/**
 * Calibrations waiting for technical review. Read from the status breakdown:
 * `reviewQueue` is only the first five rows of that queue, so its length is
 * not the count.
 */
export function reviewCount(stats: DashboardStats): number {
  return (
    stats.statusBreakdown.find((item) => item.status === 'REVIEW')?.count ?? 0
  )
}

/**
 * Jobs that fall due today and are not already late. The API's `dueToday`
 * counts every open job due on or before today, overdue ones included, so the
 * "Vencem hoje" tile subtracts `overdueJobs` to avoid counting a late job
 * twice (once as late, once as due today). `dueNextSevenDays` starts today and
 * excludes overdue work, so this is also the share of it that falls on today.
 */
export function dueTodayCount(stats: DashboardStats): number {
  return Math.max(0, stats.dueToday - stats.overdueJobs)
}

/**
 * The one definition of "quality decisions pending", used by the page meta,
 * the quality panel and the sidebar's Qualidade badge: the items of the
 * quality group that wait on a decision now. NC without a disposition, CAPA
 * past due, control charts signalling (trend or out of control) and a proficiency
 * plan past due. Work in treatment (open NC with a disposition, CAPA on time,
 * expiring competences) is followed, not pending.
 */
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

// — Throughput trend —

export type TrendPoint = { date: string; approved: number; rejected: number }

export type TrendWindow = 30 | 90

// The cursor walks UTC midnights that stand for laboratory calendar days, so
// reading its UTC day gives the day it stands for.
function isoDay(date: Date) {
  return date.toISOString().slice(0, 10)
}

/**
 * The API only returns days that had a decision; fill the window so the area
 * chart is continuous and quiet weeks read as flat rather than as gaps.
 */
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
  // The API buckets decisions by the laboratory's day, so "today" is the
  // laboratory's day too, not the browser's.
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

// — Dates —

export function daysUntil(dateString: string | null, today = new Date()) {
  if (!dateString) return null
  // A job's due date is a calendar date: the day it names, not the evening
  // before it.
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

/** Whether a standard's expiry date has passed (the "Vencido" of `formatStandardDue`). */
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
  // A standard's expiry is a date typed in a date field (stored at UTC
  // midnight): it names its own day, not the evening before.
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
