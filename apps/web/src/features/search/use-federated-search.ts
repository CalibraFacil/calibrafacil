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
  /** Some register has not answered the current query yet. */
  isFetching: boolean
  /** No register has answered the current query yet (nothing to show). */
  isPending: boolean
  /** What is in `byType` answered an earlier query: show it, do not act on it. */
  isStale: boolean
  /** The registers that failed. */
  failed: SearchFetcher[]
  /** Every register failed: nothing can be said about the query. */
  allFailed: boolean
  retry: () => void
}

/**
 * Asks every register of the scope for `query` at once (one list request per
 * register, 5 to 25 rows each) and merges the answers by type. A new query
 * replaces the previous one: its answers are ignored when they land, and the
 * rows of the last query stay on screen until the new ones arrive. A failed
 * register does not hide the others.
 */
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
