import { buildDashboardStats } from '@calibra-facil/contracts/fixtures'
import { describe, expect, it } from 'vitest'

import { resolveNavViews } from '@/app/router/route-meta'
import { qualityDecisionsPending } from '@/features/dashboard/dashboard-model'

import {
  buildNavCounts,
  listCountedViews,
  modulesNeedingAttention,
} from './nav-counts'

const manager = { audience: 'manager', canAccessFinance: true } as const
const operation = resolveNavViews('operation', manager)
const quality = resolveNavViews('quality', manager)
const noLists = new Map<string, number>()

describe('buildNavCounts', () => {
  it('counts every job in a status from the breakdown, not the five queue rows', () => {
    const stats = buildDashboardStats({
      statusBreakdown: [
        { status: 'IN_PROGRESS', count: 4 },
        { status: 'REVIEW', count: 12 },
      ],
    })
    const counts = buildNavCounts(operation, { stats, lists: noLists })
    expect(counts.get('op-review')).toEqual({ value: 12, tone: 'neutral' })
    expect(counts.get('op-bench')).toEqual({ value: 4, tone: 'neutral' })
  })

  it('counts the returned jobs from the list, which the breakdown leaves out', () => {
    // `statusBreakdown` only groups the in-flight statuses: a REJECTED row
    // there would never exist, so Devolvidas reads the list total.
    const stats = buildDashboardStats({
      statusBreakdown: [{ status: 'REJECTED', count: 9 }],
    })
    const counts = buildNavCounts(operation, {
      stats,
      lists: new Map([['op-returned', 3]]),
    })
    expect(counts.get('op-returned')).toEqual({ value: 3, tone: 'neutral' })
    const work = resolveNavViews('work', {
      audience: 'technician',
      canAccessFinance: false,
    })
    expect(
      buildNavCounts(work, {
        lists: new Map([['work-returned', 2]]),
      }).get('work-returned'),
    ).toEqual({ value: 2, tone: 'critical' })
  })

  it('marks only critical views red', () => {
    const stats = buildDashboardStats({
      overdueJobs: 3,
      statusBreakdown: [{ status: 'RENDER_FAILED', count: 1 }],
    })
    const counts = buildNavCounts(operation, {
      stats,
      lists: noLists,
    })
    expect(counts.get('op-overdue')).toEqual({ value: 3, tone: 'critical' })
    expect(counts.get('op-render-failed')).toEqual({
      value: 1,
      tone: 'critical',
    })
  })

  it('reads service-order queues from the list totals', () => {
    const counts = buildNavCounts(operation, {
      lists: new Map([
        ['op-awaiting-customer', 5],
        ['op-ready', 0],
      ]),
    })
    expect(counts.get('op-awaiting-customer')).toEqual({
      value: 5,
      tone: 'neutral',
    })
    expect(counts.has('op-ready')).toBe(false)
  })

  it('survives a partial aggregate', () => {
    const stats = buildDashboardStats({ overdueJobs: 2 })
    Reflect.deleteProperty(stats, 'statusBreakdown')
    const counts = buildNavCounts(operation, {
      stats,
      lists: noLists,
    })
    expect(counts.get('op-overdue')?.value).toBe(2)
    expect(counts.has('op-review')).toBe(false)
  })

  it('shows nothing offline, where the aggregate is unavailable', () => {
    expect(buildNavCounts(operation, { lists: noLists }).size).toBe(0)
  })

  it('splits the quality decisions the dashboard sums', () => {
    const stats = buildDashboardStats({
      nonConformancesAwaitingDisposition: 2,
      capasOverdue: 1,
      spcChartsWithSignals: 3,
      ptPlanOverdue: 1,
      openNonConformances: 9,
      capasOpen: 4,
    })
    // NC without a disposition is the NC list's own `open` total.
    const counts = buildNavCounts(quality, {
      stats,
      lists: new Map([['q-nc-disposition', 2]]),
    })
    const total =
      (counts.get('q-nc-disposition')?.value ?? 0) +
      (counts.get('q-capa-overdue')?.value ?? 0) +
      (counts.get('q-pt-plan')?.value ?? 0)
    // The charts with a signal stay on the dashboard only: the SPC register
    // opens every chart, so it carries no number (see the parity test).
    expect(counts.has('q-spc')).toBe(false)
    expect(total + (stats.spcChartsWithSignals ?? 0)).toBe(
      qualityDecisionsPending(stats).total,
    )
  })
})

describe('modulesNeedingAttention', () => {
  it('puts a dot only where a critical view has work', () => {
    const views = [...operation, ...quality]
    const stats = buildDashboardStats({
      statusBreakdown: [{ status: 'REVIEW', count: 7 }],
      capasOverdue: 1,
    })
    const counts = buildNavCounts(views, {
      stats,
      lists: noLists,
    })
    expect([...modulesNeedingAttention(views, counts, 'manager')]).toEqual([
      'quality',
    ])
  })

  it("gives a technician dots only for their own queues, not the lab's", () => {
    const technician = {
      audience: 'technician',
      canAccessFinance: false,
    } as const
    const views = [
      ...resolveNavViews('work', technician),
      ...resolveNavViews('operation', technician),
      ...resolveNavViews('quality', technician),
    ]
    // Lab-wide: overdue jobs, a failed render, NCs without a disposition
    // and an overdue CAPA, none of which a technician can act on.
    const stats = buildDashboardStats({
      overdueJobs: 3,
      statusBreakdown: [{ status: 'RENDER_FAILED', count: 1 }],
      nonConformancesAwaitingDisposition: 2,
      capasOverdue: 1,
    })
    const quiet = buildNavCounts(views, { stats, lists: noLists })
    expect([...modulesNeedingAttention(views, quiet, 'technician')]).toEqual([])
    // The same counts still show as numbers in the views panel.
    expect(quiet.get('op-overdue')?.value).toBe(3)

    // A calibration returned to them is theirs to fix.
    const returned = buildNavCounts(views, {
      stats,
      lists: new Map([['work-returned', 1]]),
    })
    expect([...modulesNeedingAttention(views, returned, 'technician')]).toEqual(
      ['work'],
    )
  })
})

describe('listCountedViews', () => {
  const technicianWork = resolveNavViews('work', {
    audience: 'technician',
    canAccessFinance: false,
  })

  it('counts every list-counted view online', () => {
    const ids = listCountedViews(technicianWork, false).map((view) => view.id)
    expect(ids).toEqual([
      'work-returned',
      'work-in-progress',
      'work-drafts',
      'work-so-evaluation',
    ])
  })

  it('drops offline the views the local list cannot filter', () => {
    // `technician=me` is ignored by the desktop's local store: the number
    // would count the whole bench.
    expect(listCountedViews(technicianWork, true)).toEqual([])
    const offlineOperation = listCountedViews(operation, true).map(
      (view) => view.id,
    )
    expect(offlineOperation).toContain('op-returned')
    expect(offlineOperation).toContain('op-awaiting-customer')
    // Requests are a cloud-only list.
    expect(offlineOperation).not.toContain('op-triage')
  })
})
