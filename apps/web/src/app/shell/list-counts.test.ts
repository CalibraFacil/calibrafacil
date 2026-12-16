import { describe, expect, it } from 'vitest'

import { resolveNavViews } from '@/app/router/route-meta'

import { navCountBatch, navCountTotals } from './list-counts'
import { listCountedViews } from './nav-counts'

const manager = { audience: 'manager', canAccessFinance: true } as const

describe('the nav count batch', () => {
  it('QA-047: one request carries every list-counted view of a module', () => {
    const views = listCountedViews(resolveNavViews('operation', manager), false)
    const batch = navCountBatch(views)

    expect([...batch.slices.keys()]).toEqual(views.map((view) => view.id))
    expect(batch.lists).toContainEqual({ list: 'jobs', status: 'REJECTED' })
    expect(batch.lists).toContainEqual({
      list: 'serviceOrders',
      status: 'ready_for_pickup',
    })
  })

  it('an intake lane counts its requests and service orders together', () => {
    const batch = navCountBatch([
      { id: 'op-triage', to: '/dashboard/intake', search: { lane: 'triage' } },
    ])

    expect(batch.lists).toEqual([
      { list: 'requests', status: 'PENDING' },
      { list: 'requests', status: 'UNDER_REVIEW' },
      { list: 'serviceOrders', status: 'opened' },
    ])
    expect(navCountTotals(batch, { lists: [2, 1, 4] })).toEqual(
      new Map([['op-triage', 7]]),
    )
  })

  it("a technician's own queue asks the server for the signed-in member's rows", () => {
    const batch = navCountBatch([
      {
        id: 'work-returned',
        to: '/dashboard/jobs',
        search: { status: 'REJECTED', technician: 'me' },
      },
    ])

    expect(batch.lists).toEqual([
      { list: 'jobs', status: 'REJECTED', mine: true },
    ])
  })

  it('a list the member may not read stays unknown instead of reading as zero', () => {
    const batch = navCountBatch([
      { id: 'op-triage', to: '/dashboard/intake', search: { lane: 'triage' } },
      {
        id: 'quality-nc',
        to: '/dashboard/nc',
        search: { status: 'open' },
      },
    ])

    expect(navCountTotals(batch, { lists: [1, null, 2, 5] })).toEqual(
      new Map([['quality-nc', 5]]),
    )
  })
})
