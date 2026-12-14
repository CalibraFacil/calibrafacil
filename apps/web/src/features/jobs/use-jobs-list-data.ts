import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'

import { jobsListQueryOptions } from '@/features/jobs/queries'
import type { JobsListDue, JobsListStatus } from './types'

export function useJobsListData({
  activeOrganizationId,
  enabled,
  page,
  search,
  statusFilter,
  due,
  technicianId,
  limit,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  search: string
  statusFilter: JobsListStatus | ''
  due?: JobsListDue | ''
  technicianId?: string
  limit?: number
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const queryInput = useMemo(
    () => ({
      organizationId,
      page,
      search,
      statusFilter,
      ...(due ? { due } : {}),
      ...(technicianId ? { technicianId } : {}),
      ...(limit ? { limit } : {}),
    }),
    [organizationId, page, search, statusFilter, due, technicianId, limit],
  )

  return useQuery({
    ...jobsListQueryOptions(queryInput),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}
