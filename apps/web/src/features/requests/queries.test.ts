import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import { calibraApi } from '@/utils/api'

import {
  calibrationRequestCountQueryOptions,
  calibrationRequestDetailQueryOptions,
  calibrationRequestsListQueryInputFromUrl,
  calibrationRequestsListQueryOptions,
  requestConversionServicesQueryOptions,
  requestTechniciansQueryOptions,
} from './queries'

vi.mock('@/utils/api', () => ({
  calibraApi: { calibrationRequests: { list: vi.fn() } },
}))

function previousCountQuery(org: string) {
  return new QueryClient()
    .getQueryCache()
    .build<number, Error, number, readonly unknown[]>(new QueryClient(), {
      queryKey: ['calibration-requests', org, 'count', 'ba', ''],
    })
}

describe('requests feature queries', () => {
  describe('status tab counts', () => {
    it('key on the committed search and the status filter', () => {
      expect(
        calibrationRequestCountQueryOptions('org-1', 'balança', 'PENDING')
          .queryKey,
      ).toEqual([
        'calibration-requests',
        'org-1',
        'count',
        'balança',
        'PENDING',
      ])
    })

    it('ask the list endpoint for a page of one, without an empty search', async () => {
      vi.mocked(calibraApi.calibrationRequests.list).mockResolvedValue({
        data: [],
        pagination: { page: 1, limit: 1, total: 3, totalPages: 3 },
      })
      const options = calibrationRequestCountQueryOptions('org-1', '', '')
      const total = await new QueryClient().fetchQuery(options)

      expect(total).toBe(3)
      expect(calibraApi.calibrationRequests.list).toHaveBeenCalledWith({
        query: { page: 1, limit: 1, query: undefined, status: undefined },
      })
    })

    it('keep the last number while a new search loads, within one organization', () => {
      const { placeholderData } = calibrationRequestCountQueryOptions(
        'org-1',
        'b',
        '',
      )
      if (typeof placeholderData !== 'function') {
        throw new Error('count queries must define placeholderData')
      }
      expect(placeholderData(5, previousCountQuery('org-1'))).toBe(5)
      expect(placeholderData(5, previousCountQuery('org-2'))).toBeUndefined()
    })
  })

  it('keys calibration request lists by organization and filters', () => {
    const options = calibrationRequestsListQueryOptions({
      organizationId: 'org-1',
      page: 2,
      limit: 20,
      search: 'urgente',
      statusFilter: 'UNDER_REVIEW',
    })

    expect(options.queryKey).toEqual([
      'calibration-requests',
      'org-1',
      2,
      'urgente',
      'UNDER_REVIEW',
    ])
  })

  it('derives list input from URL filters', () => {
    expect(
      calibrationRequestsListQueryInputFromUrl(
        'org-1',
        new URL(
          'https://app.example.test/dashboard/requests?page=3&query=balanca&status=APPROVED',
        ),
      ),
    ).toEqual({
      organizationId: 'org-1',
      page: 3,
      limit: 20,
      search: 'balanca',
      statusFilter: 'APPROVED',
    })
  })

  it('ignores invalid URL filters', () => {
    expect(
      calibrationRequestsListQueryInputFromUrl(
        'org-1',
        new URL(
          'https://app.example.test/dashboard/requests?page=-2&status=UNKNOWN',
        ),
      ),
    ).toEqual({
      organizationId: 'org-1',
      page: 1,
      limit: 20,
      search: '',
      statusFilter: '',
    })
  })

  it('keys request detail dependencies by organization', () => {
    expect(calibrationRequestDetailQueryOptions('org-1', 10).queryKey).toEqual([
      'calibration-request',
      'org-1',
      '10',
    ])
    expect(requestConversionServicesQueryOptions('org-1').queryKey).toEqual([
      'services',
      'org-1',
      'request-conversion',
    ])
    expect(requestTechniciansQueryOptions('org-1').queryKey).toEqual([
      'jobs',
      'org-1',
      'technicians',
    ])
  })
})
