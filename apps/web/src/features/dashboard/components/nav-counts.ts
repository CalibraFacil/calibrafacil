import { useQuery } from '@tanstack/react-query'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { DashboardIconId } from '@/app/router/route-meta'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  qualityDecisionsPending,
  reviewCount,
} from '@/features/dashboard/dashboard-model'
import {
  dashboardStatsQueryOptions,
  type DashboardStats,
} from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

/** A count shown at the end of a sidebar item. */
export type NavCount = {
  value: number
  tone: SignalTone
  /** What the number counts, for screen readers and the tooltip. */
  label: string
}

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

/**
 * The sidebar's count badges, derived from the dashboard aggregate the home
 * page already loads (same query, same cache). Only work that waits on
 * someone gets a badge, and a zero never shows: a sidebar full of numbers
 * stops being read.
 */
export function buildNavCounts(
  stats: DashboardStats,
): Partial<Record<DashboardIconId, NavCount>> {
  const counts: Partial<Record<DashboardIconId, NavCount>> = {}
  const inReview = reviewCount(stats)

  if (stats.overdueJobs > 0) {
    counts.jobs = {
      value: stats.overdueJobs,
      tone: 'critical',
      label: plural(
        stats.overdueJobs,
        'calibração atrasada',
        'calibrações atrasadas',
      ),
    }
  } else if (inReview > 0) {
    counts.jobs = {
      value: inReview,
      tone: 'neutral',
      label: plural(
        inReview,
        'calibração em revisão',
        'calibrações em revisão',
      ),
    }
  }

  if (stats.pendingCalibrationRequests > 0) {
    counts.requests = {
      value: stats.pendingCalibrationRequests,
      tone: 'neutral',
      label: plural(
        stats.pendingCalibrationRequests,
        'solicitação aguardando triagem',
        'solicitações aguardando triagem',
      ),
    }
  }

  if (stats.expiringStandards > 0) {
    counts.standards = {
      value: stats.expiringStandards,
      tone: 'warning',
      label: plural(
        stats.expiringStandards,
        'padrão vence em 30 dias',
        'padrões vencem em 30 dias',
      ),
    }
  }

  // The quality group: each child counts its own part of the pending
  // decisions, and the group sums exactly those parts (the same number the
  // dashboard shows as "decisões de qualidade pendentes").
  const quality = qualityDecisionsPending(stats)

  if (quality.nonConformances > 0) {
    counts.nonconformity = {
      value: quality.nonConformances,
      tone: 'critical',
      label: plural(
        quality.nonConformances,
        'NC sem disposição',
        'NC sem disposição',
      ),
    }
  }

  if (quality.capas > 0) {
    counts.capa = {
      value: quality.capas,
      tone: 'critical',
      label: plural(quality.capas, 'CAPA atrasada', 'CAPA atrasadas'),
    }
  }

  if (quality.controlCharts > 0) {
    counts.controlChart = {
      value: quality.controlCharts,
      tone: 'critical',
      label: plural(
        quality.controlCharts,
        'carta de controle com sinal',
        'cartas de controle com sinal',
      ),
    }
  }

  if (quality.proficiencyPlan > 0) {
    counts.proficiency = {
      value: quality.proficiencyPlan,
      tone: 'critical',
      label: plural(
        quality.proficiencyPlan,
        'item do plano de EP atrasado',
        'itens do plano de EP atrasados',
      ),
    }
  }

  if (quality.total > 0) {
    counts.quality = {
      value: quality.total,
      tone: 'critical',
      label: plural(
        quality.total,
        'decisão de qualidade pendente',
        'decisões de qualidade pendentes',
      ),
    }
  }

  return counts
}

export function useNavCounts(): Partial<Record<DashboardIconId, NavCount>> {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  // The aggregate is cloud-only; offline on the desktop the sidebar has no counts.
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data } = useQuery({
    ...dashboardStatsQueryOptions(activeOrganizationId ?? 'no-org'),
    // The aggregate runs 40+ queries. The sidebar is on every page, so it
    // never polls on its own: it reads whatever the cache holds, refetching at
    // most every five minutes (on mount or focus). The home page keeps its own
    // 60 s poll, which refreshes these badges too while it is open.
    refetchInterval: false,
    staleTime: 5 * 60_000,
    enabled:
      Boolean(activeOrganizationId) &&
      !isContextSwitching &&
      !cloudOnlyUnavailable,
    select: buildNavCounts,
  })
  return data ?? {}
}
