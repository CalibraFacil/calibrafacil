import { beforeEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'

const listMock = vi.hoisted(() => vi.fn())

vi.mock('@/utils/api', () => ({
  calibraApi: { standards: { list: listMock } },
}))

import { standardsListQueryOptions } from './queries'

function page(rows: number, total: number, pageNumber: number) {
  return {
    data: Array.from({ length: rows }, (_row, index) => ({ id: index })),
    pagination: { page: pageNumber, limit: 20, total, totalPages: 0 },
  }
}

describe('standards list query', () => {
  beforeEach(() => listMock.mockReset())

  it('answers a stale ?page= past the end with the last page', async () => {
    listMock
      .mockResolvedValueOnce(page(0, 25, 9))
      .mockResolvedValueOnce(page(5, 25, 2))

    const result = await new QueryClient().fetchQuery(
      standardsListQueryOptions({
        organizationId: 'org-1',
        page: 9,
        limit: 20,
        search: '',
        statusFilter: '',
      }),
    )

    expect(listMock).toHaveBeenCalledTimes(2)
    expect(listMock.mock.calls[1]?.[0].query.page).toBe(2)
    expect(result.data).toHaveLength(5)
  })

  it('does not refetch when the filter simply matches nothing', async () => {
    listMock.mockResolvedValueOnce(page(0, 0, 3))

    await new QueryClient().fetchQuery(
      standardsListQueryOptions({
        organizationId: 'org-1',
        page: 3,
        limit: 20,
        search: 'zzz',
        statusFilter: '',
      }),
    )

    expect(listMock).toHaveBeenCalledTimes(1)
  })
})
