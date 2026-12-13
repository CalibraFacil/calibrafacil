import { t } from '@lingui/core/macro'
import type {
  ComparisonResponse,
  ReportPeriod,
  ReportUnitOption,
} from './types'
import {
  formatInstant,
  formatLocale,
  formatNumber,
} from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type ComparisonSortKey =
  | 'unitName'
  | 'jobsCreatedInPeriod'
  | 'approvedInPeriod'
  | 'rejectedInPeriod'
  | 'pendingNow'
  | 'overdueNow'
  | 'approvalRate'

export type SortDirection = 'asc' | 'desc'

/**
 * The period names. Getters, so each read is in the active locale: the map is
 * built at import, before any locale is active.
 */
export const REPORT_PERIOD_LABELS: Record<ReportPeriod, string> = {
  get '7d'() {
    return t`7 dias`
  },
  get '30d'() {
    return t`30 dias`
  },
  get '90d'() {
    return t`90 dias`
  },
  get month() {
    return t`Mês atual`
  },
}

export const REPORT_PERIOD_OPTIONS: ReportPeriod[] = [
  '7d',
  '30d',
  '90d',
  'month',
]

export function getHealthBadgeVariant(
  status: ComparisonResponse['rows'][number]['healthStatus'],
) {
  if (status === 'critical') return 'error' as const
  if (status === 'attention') return 'secondary' as const
  return 'outline' as const
}

/** The status vocabulary tone of a unit's health (critical / attention / healthy). */
export function getHealthTone(
  status: ComparisonResponse['rows'][number]['healthStatus'],
): SignalTone {
  if (status === 'critical') return 'critical'
  if (status === 'attention') return 'warning'
  return 'ok'
}

export function getHealthLabel(
  status: ComparisonResponse['rows'][number]['healthStatus'],
) {
  if (status === 'critical') return t`Crítica`
  if (status === 'attention') return t`Atenção`
  return t`Saudável`
}

export function getEffectiveSelectedUnitIds(
  selectedUnitIds: number[],
  availableUnits: ReportUnitOption[],
) {
  return selectedUnitIds.length > 0
    ? selectedUnitIds
    : availableUnits.map((unit) => unit.id)
}

export function getNextSelectedUnitIds({
  unitId,
  selectedUnitIds,
  availableUnits,
}: {
  unitId: number
  selectedUnitIds: number[]
  availableUnits: ReportUnitOption[]
}) {
  const currentSelection = getEffectiveSelectedUnitIds(
    selectedUnitIds,
    availableUnits,
  )

  const nextSelection = currentSelection.includes(unitId)
    ? currentSelection.filter((id) => id !== unitId)
    : [...currentSelection, unitId]

  if (nextSelection.length === 0) {
    return selectedUnitIds
  }

  if (nextSelection.length === availableUnits.length) {
    return []
  }

  return nextSelection.sort((a, b) => a - b)
}

export function sortComparisonRows({
  rows,
  sortKey,
  sortDirection,
}: {
  rows: ComparisonResponse['rows']
  sortKey: ComparisonSortKey
  sortDirection: SortDirection
}) {
  return [...rows].sort((a, b) => {
    const aValue = a[sortKey]
    const bValue = b[sortKey]

    if (typeof aValue === 'string' && typeof bValue === 'string') {
      return sortDirection === 'asc'
        ? aValue.localeCompare(bValue, formatLocale())
        : bValue.localeCompare(aValue, formatLocale())
    }

    const left = Number(aValue)
    const right = Number(bValue)
    return sortDirection === 'asc' ? left - right : right - left
  })
}

export function getNextComparisonSort({
  currentSortKey,
  currentSortDirection,
  nextSortKey,
}: {
  currentSortKey: ComparisonSortKey
  currentSortDirection: SortDirection
  nextSortKey: ComparisonSortKey
}): { sortKey: ComparisonSortKey; sortDirection: SortDirection } {
  if (currentSortKey === nextSortKey) {
    return {
      sortKey: currentSortKey,
      sortDirection: currentSortDirection === 'asc' ? 'desc' : 'asc',
    }
  }

  return {
    sortKey: nextSortKey,
    sortDirection: nextSortKey === 'unitName' ? 'asc' : 'desc',
  }
}

export function formatReportRange(
  range: { startDate: string; endDate: string } | null | undefined,
) {
  if (!range) return t`Período selecionado`

  const start = formatInstant(range.startDate, 'date-medium-natural')
  const end = formatInstant(range.endDate, 'date-medium-natural')
  return t`${start} até ${end}`
}

/** "1 calibração" / "3 calibrações": a count with its noun in the right number. */
export function pluralize(count: number, one: string, many: string) {
  return `${formatNumber(count)} ${count === 1 ? one : many}`
}

export type TrendPoint = { date: string; approved: number; rejected: number }

const DAY_MS = 24 * 60 * 60 * 1000
const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})/

function dayNumber(date: string): number | null {
  const match = CALENDAR_DAY.exec(date)
  if (!match) return null
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
}

/**
 * The API sends only the days that had a decision. A column chart on those
 * alone spaces a quiet week like a busy one: this adds the missing calendar
 * days between the first and the last with zeros, so the axis is even.
 */
export function fillTrendDays(points: ReadonlyArray<TrendPoint>): TrendPoint[] {
  const byDay = new Map<number, TrendPoint>()
  for (const point of points) {
    const day = dayNumber(point.date)
    if (day === null) return [...points]
    byDay.set(day, point)
  }
  if (byDay.size === 0) return []
  const days = [...byDay.keys()]
  const first = Math.min(...days)
  const last = Math.max(...days)
  const filled: TrendPoint[] = []
  for (let day = first; day <= last; day += DAY_MS) {
    filled.push(
      byDay.get(day) ?? {
        date: new Date(day).toISOString().slice(0, 10),
        approved: 0,
        rejected: 0,
      },
    )
  }
  return filled
}
