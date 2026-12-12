import { describe, expect, it } from 'vitest'

import { groupResults } from './grouping'
import type { SearchHit, SearchType } from './types'

function hit(
  type: SearchType,
  id: number,
  overrides: Partial<SearchHit> = {},
): SearchHit {
  return {
    key: `${type}:${id}`,
    type,
    title: `${type} ${id}`,
    code: null,
    subtitle: '',
    href: `/dashboard/${type}/${id}`,
    peekId: null,
    listPath: null,
    status: null,
    codes: [],
    keys: [],
    names: [`${type} ${id}`],
    ...overrides,
  }
}

describe('groupResults', () => {
  it('groups by type in the fixed order and caps each group', () => {
    const jobs = [1, 2, 3, 4, 5, 6, 7].map((id) => hit('job', id))
    const customers = [1, 2].map((id) => hit('customer', id))
    const { groups, topHit } = groupResults(
      {
        customer: { hits: customers, total: 2 },
        job: { hits: jobs, total: 31 },
      },
      { query: 'xyz', cap: 5 },
    )
    expect(topHit).toBeNull()
    expect(groups.map((group) => group.type)).toEqual(['job', 'customer'])
    expect(groups[0]?.hits).toHaveLength(5)
    expect(groups[0]).toMatchObject({ total: 31, hasMore: true })
    expect(groups[1]).toMatchObject({ total: 2, hasMore: false })
  })

  it('has no group for a type without hits', () => {
    const { groups } = groupResults(
      {
        job: { hits: [], total: 0 },
        asset: { hits: [hit('asset', 1)], total: 1 },
      },
      { query: 'xyz', cap: 5 },
    )
    expect(groups.map((group) => group.type)).toEqual(['asset'])
  })

  it('promotes an exact code to the top and takes it out of its group', () => {
    const exact = hit('job', 9, { codes: ['CAL-2026-0125'] })
    const { topHit, groups } = groupResults(
      {
        job: { hits: [hit('job', 1), exact], total: 2 },
        customer: { hits: [hit('customer', 1)], total: 1 },
      },
      { query: 'CAL-2026-0125', cap: 5 },
    )
    expect(topHit?.key).toBe('job:9')
    expect(
      groups.find((group) => group.type === 'job')?.hits.map((h) => h.key),
    ).toEqual(['job:1'])
    // Taking it out of its group does not make the group look truncated.
    expect(groups.find((group) => group.type === 'job')?.hasMore).toBe(false)
  })

  it('does not promote a mere prefix, or anything when asked not to', () => {
    const prefix = hit('job', 1, { codes: ['CAL-2026-0125'] })
    expect(
      groupResults(
        { job: { hits: [prefix], total: 1 } },
        { query: 'CAL-2026', cap: 5 },
      ).topHit,
    ).toBeNull()
    const exact = hit('job', 2, { codes: ['CAL-2026-0125'] })
    const scoped = groupResults(
      { job: { hits: [exact], total: 1 } },
      { query: 'CAL-2026-0125', cap: 5, promoteExact: false },
    )
    expect(scoped.topHit).toBeNull()
    expect(scoped.groups[0]?.hits).toHaveLength(1)
  })

  it('orders groups by their best hit: an exact serial lifts its type', () => {
    const asset = hit('asset', 1, { keys: ['SN-7'], names: ['Balança'] })
    const { groups, topHit } = groupResults(
      {
        job: { hits: [hit('job', 1), hit('job', 2)], total: 2 },
        asset: {
          hits: [asset, hit('asset', 2, { keys: ['SN-70'] })],
          total: 2,
        },
      },
      { query: 'SN-7', cap: 5 },
    )
    expect(topHit?.key).toBe('asset:1')
    expect(groups.map((group) => group.type)).toEqual(['asset', 'job'])
  })
})
