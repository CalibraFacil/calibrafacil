import { keepPreviousData, useQueries } from '@tanstack/react-query'

import type { SearchScope } from './availability'
import { searchKeys } from './keys'
import type { SearchFetcher } from './sources'
import {
  SEARCH_MIN_LENGTH,
  type SearchSourceResult,
  type SearchType,
} from './types'

export const SEARCH_STALE_TIME_MS = 30_000

export type FederatedSearch = {
  byType: Partial<Record<SearchType, SearchSourceResult>>
  isFetching: boolean
  isPending: boolean
  isStale: boolean
  failed: SearchFetcher[]
  allFailed: boolean
  retry: () => void
}

export function useFederatedSearch({
  query,
  scope,
  limit,
  enabled = true,
}: {
  query: string
  scope: SearchScope
  limit: number
  enabled?: boolean
}): FederatedSearch {
  const active = enabled && query.length >= SEARCH_MIN_LENGTH
  const queries = useQueries({
    queries: scope.fetchers.map((fetcher) => ({
      queryKey: searchKeys.results(fetcher.id, query, limit),
      queryFn: () => fetcher.run(query, limit),
      enabled: active,
      staleTime: SEARCH_STALE_TIME_MS,
      retry: 1,
      placeholderData: keepPreviousData,
    })),
  })

  const byType: FederatedSearch['byType'] = {}
  const failed: SearchFetcher[] = []
  queries.forEach((result, index) => {
    const fetcher = scope.fetchers[index]
    if (!fetcher) return
    if (result.isError) failed.push(fetcher)
    if (result.data) Object.assign(byType, result.data)
  })

  return {
    byType,
    isFetching: active && queries.some((result) => result.isFetching),
    isPending: active && queries.some((result) => result.isPending),
    isStale: queries.some((result) => result.isPlaceholderData),
    failed,
    allFailed: queries.length > 0 && queries.every((result) => result.isError),
    retry: () => {
      for (const result of queries) {
        if (result.isError) void result.refetch()
      }
    },
  }
}
