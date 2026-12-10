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
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  search: string
  statusFilter: JobsListStatus | ''
  due?: JobsListDue | ''
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const queryInput = useMemo(
    () => ({
      organizationId,
      page,
      search,
      statusFilter,
      ...(due ? { due } : {}),
    }),
    [organizationId, page, search, statusFilter, due],
  )

  // The list options keep the previous page's rows as placeholder data, so
  // paging and filtering never flash back to the skeleton.
  return useQuery({
    ...jobsListQueryOptions(queryInput),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}
