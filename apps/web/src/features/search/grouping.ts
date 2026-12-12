import { MATCH_TIER, rankHits, type HitScore } from './ranking'
import {
  SEARCH_TYPES,
  type SearchHit,
  type SearchSourceResult,
  type SearchType,
} from './types'

export type SearchGroup = {
  type: SearchType
  /** The best hits of the type, capped. */
  hits: SearchHit[]
  /** How many the register holds for the query. */
  total: number
  /** Whether the register holds more than the group shows ("Ver todos"). */
  hasMore: boolean
  /** `total` is a lower bound (see `SearchSourceResult.partial`). */
  partial: boolean
  /** The register's own list page, when the type has one. */
  listPath: string | null
}

export type GroupedResults = {
  /** An exact identifier match, shown first so Enter opens it. */
  topHit: SearchHit | null
  groups: SearchGroup[]
}

export type GroupingOptions = {
  query: string
  /** Hits a group shows. */
  cap: number
  /** Pull an exact match out into `topHit`. */
  promoteExact?: boolean
}

/**
 * Ranks every register's hits together and groups them by type. Groups are
 * ordered by their best hit (an exact code puts its type first), then by the
 * fixed type order. A type with no hits has no group.
 */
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
