import { MATCH_TIER, rankHits, type HitScore } from './ranking'
import {
  SEARCH_TYPES,
  type SearchHit,
  type SearchSourceResult,
  type SearchType,
} from './types'

export type SearchGroup = {
  type: SearchType
  hits: SearchHit[]
  total: number
  hasMore: boolean
  partial: boolean
  listPath: string | null
}

export type GroupedResults = {
  topHit: SearchHit | null
  groups: SearchGroup[]
}

export type GroupingOptions = {
  query: string
  cap: number
  promoteExact?: boolean
}

export function groupResults(
  byType: Partial<Record<SearchType, SearchSourceResult>>,
  { query, cap, promoteExact = true }: GroupingOptions,
): GroupedResults {
  const all = SEARCH_TYPES.flatMap((type) => byType[type]?.hits ?? [])
  const ranked = rankHits(all, query)
  const best = ranked[0]
  const promoted =
    promoteExact && best && best.score.tier <= MATCH_TIER.exactKey
      ? best.hit
      : null

  const bestScoreByType = new Map<SearchType, HitScore>()
  const hitsByType = new Map<SearchType, SearchHit[]>()
  for (const { hit, score } of ranked) {
    if (hit === promoted) continue
    if (!bestScoreByType.has(hit.type)) bestScoreByType.set(hit.type, score)
    hitsByType.set(hit.type, [...(hitsByType.get(hit.type) ?? []), hit])
  }

  const groups = SEARCH_TYPES.flatMap((type): SearchGroup[] => {
    const hits = hitsByType.get(type)
    if (!hits || hits.length === 0) return []
    const total = byType[type]?.total ?? hits.length
    const shown = hits.slice(0, cap)
    const promotedFromType = promoted?.type === type ? 1 : 0
    return [
      {
        type,
        hits: shown,
        total,
        hasMore:
          total > shown.length + promotedFromType ||
          byType[type]?.partial === true,
        partial: byType[type]?.partial === true,
        listPath: shown[0]?.listPath ?? null,
      },
    ]
  })

  groups.sort((a, b) => {
    const scoreA = bestScoreByType.get(a.type)
    const scoreB = bestScoreByType.get(b.type)
    return (
      (scoreA?.tier ?? MATCH_TIER.other) - (scoreB?.tier ?? MATCH_TIER.other) ||
      SEARCH_TYPES.indexOf(a.type) - SEARCH_TYPES.indexOf(b.type)
    )
  })

  return { topHit: promoted, groups }
}
