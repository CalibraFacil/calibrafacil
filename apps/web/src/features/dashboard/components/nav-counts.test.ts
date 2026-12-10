import { buildDashboardStats } from '@calibra-facil/contracts/fixtures'
import { describe, expect, it } from 'vitest'

import type { DashboardStats } from '@/features/dashboard/queries'
import { qualityDecisionsPending } from '@/features/dashboard/dashboard-model'

import { buildNavCounts } from './nav-counts'

const reviewJob = (id: number): DashboardStats['reviewQueue'][number] => ({
  id,
  jobId: `CAL-${id}`,
  customerName: null,
  assetName: null,
  serviceName: null,
  technicianName: null,
  status: 'REVIEW',
  dueDate: null,
  isOverdue: false,
  createdAt: '2026-09-01T00:00:00.000Z',
})

describe('buildNavCounts', () => {
  it('counts every calibration in review, not the five rows the dashboard lists', () => {
    const stats = buildDashboardStats({
      statusBreakdown: [
        { status: 'IN_PROGRESS', count: 4 },
        { status: 'REVIEW', count: 12 },
      ],
      reviewQueue: [1, 2, 3, 4, 5].map(reviewJob),
    })

    expect(buildNavCounts(stats).jobs).toEqual({
      value: 12,
      tone: 'neutral',
      label: '12 calibrações em revisão',
    })
  })

  it('makes the Qualidade badge the sum of its children, the same number the dashboard shows', () => {
    const stats = buildDashboardStats({
      nonConformancesAwaitingDisposition: 2,
      capasOverdue: 1,
      spcChartsWithSignals: 3,
      ptPlanOverdue: 1,
      // Followed, not pending: no badge.
      openNonConformances: 9,
      capasOpen: 4,
    })

    const counts = buildNavCounts(stats)
    expect(counts.nonconformity?.value).toBe(2)
    expect(counts.capa?.value).toBe(1)
    expect(counts.controlChart?.value).toBe(3)
    expect(counts.proficiency?.value).toBe(1)
    expect(counts.quality?.value).toBe(7)
    expect(counts.quality?.value).toBe(qualityDecisionsPending(stats).total)
    expect(counts.quality?.label).toBe('7 decisões de qualidade pendentes')
  })

  it('shows no badge for a zero', () => {
    expect(buildNavCounts(buildDashboardStats())).toEqual({})
  })
})
