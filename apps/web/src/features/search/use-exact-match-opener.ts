import { useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import type { SearchScope } from './availability'
import { groupResults } from './grouping'
import { searchKeys } from './keys'
import type { SearchHit, SearchSourceResult, SearchType } from './types'
import { SEARCH_STALE_TIME_MS } from './use-federated-search'

/**
 * Enter pressed before the registers answered (a code pasted and confirmed at
 * once): asks them now, through the same cache keys the list on screen uses so
 * the requests are shared, and hands the exact match to `onOpen` when it
 * resolves. Nothing opens when no hit is an exact identifier match, when the
 * user types again (`cancel`) or when the palette goes away.
 */
export function useExactMatchOpener({
  scope,
  limit,
  onOpen,
}: {
  scope: SearchScope
  limit: number
  onOpen: (hit: SearchHit) => void
}) {
  const queryClient = useQueryClient()
  const pending = useRef<string | null>(null)
  useMountEffect(() => () => {
    pending.current = null
  })

  return {
    cancel: () => {
      pending.current = null
    },
    request: (query: string) => {
      pending.current = query
      void Promise.all(
        scope.fetchers.map(async (fetcher) => {
          try {
            return await queryClient.fetchQuery({
              queryKey: searchKeys.results(fetcher.id, query, limit),
              queryFn: () => fetcher.run(query, limit),
              staleTime: SEARCH_STALE_TIME_MS,
            })
          } catch {
            // One register failing does not hide the others.
            return {}
          }
        }),
      ).then((answers) => {
        if (pending.current !== query) return
        pending.current = null
        const byType: Partial<Record<SearchType, SearchSourceResult>> = {}
        for (const answer of answers) Object.assign(byType, answer)
        const { topHit } = groupResults(byType, {
          query,
          cap: 1,
          promoteExact: true,
        })
        if (topHit) onOpen(topHit)
      })
    },
  }
}
