import { queryOptions } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { jobKeys } from '@/features/jobs/keys'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'

import { CERTIFICATE_TAB_STATUS, type CertificateTab } from './search'

export const CERTIFICATES_PAGE_SIZE = 25

type CertificatesListInput = {
  organizationId: string
  tab: CertificateTab
  page: number
  search: string
}

export function certificatesListQueryOptions(input: CertificatesListInput) {
  const status = CERTIFICATE_TAB_STATUS[input.tab]
  return queryOptions({
    queryKey: jobKeys.list({
      organizationId: input.organizationId,
      page: input.page,
      search: input.search,
      statusFilter: status,
    }),
    queryFn: () =>
      calibraApi.jobs.list({
        query: {
          page: input.page,
          limit: CERTIFICATES_PAGE_SIZE,
          query: input.search || undefined,
          status,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      jobKeys.listScope(input.organizationId),
    ),
  })
}

export function certificatesCountQueryOptions(input: {
  organizationId: string
  tab: CertificateTab
  search: string
}) {
  const status = CERTIFICATE_TAB_STATUS[input.tab]
  return queryOptions({
    queryKey: jobKeys.count({
      organizationId: input.organizationId,
      search: input.search,
      statusFilter: status,
      due: '',
    }),
    queryFn: async () => {
      const result = await calibraApi.jobs.list({
        query: {
          page: 1,
          limit: 1,
          query: input.search || undefined,
          status,
        },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
  })
}
