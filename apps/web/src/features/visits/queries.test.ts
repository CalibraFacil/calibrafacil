import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { calibraApi } from '@/utils/api'
import { visitCountQueryOptions } from './queries'

vi.mock('@/utils/api', () => ({
  calibraApi: { visits: { list: vi.fn() } },
}))

function previousCountQuery(org: string) {
  return new QueryClient()
    .getQueryCache()
    .build<number, Error, number, readonly unknown[]>(new QueryClient(), {
      queryKey: ['visits', org, 'count', 'PROPOSED', false, false],
    })
}

describe('visits status tab counts', () => {
  const input = {
    organizationId: 'org-1',
    status: 'PROPOSED',
    mine: true,
    rescheduleRequested: false,
  } as const

  it('key on the scope (mine / unit) and the reschedule filter', () => {
    expect(visitCountQueryOptions(input).queryKey).toEqual([
      'visits',
      'org-1',
      'count',
      'PROPOSED',
      true,
      false,
    ])
    expect(
      visitCountQueryOptions({ ...input, mine: false }).queryKey,
    ).not.toEqual(visitCountQueryOptions(input).queryKey)
  })

  it('ask the list endpoint for a page of one', async () => {
    vi.mocked(calibraApi.visits.list).mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 1, total: 4, totalPages: 4 },
    })
    const total = await new QueryClient().fetchQuery(
      visitCountQueryOptions(input),
    )

    expect(total).toBe(4)
    expect(calibraApi.visits.list).toHaveBeenCalledWith({
      query: {
        page: 1,
        limit: 1,
        status: 'PROPOSED',
        mine: true,
        rescheduleRequested: undefined,
      },
    })
  })

  it('keep the last number while the scope switches, within one organization', () => {
    const { placeholderData } = visitCountQueryOptions(input)
    if (typeof placeholderData !== 'function') {
      throw new Error('count queries must define placeholderData')
    }
    expect(placeholderData(9, previousCountQuery('org-1'))).toBe(9)
    expect(placeholderData(9, previousCountQuery('org-2'))).toBeUndefined()
  })
})
