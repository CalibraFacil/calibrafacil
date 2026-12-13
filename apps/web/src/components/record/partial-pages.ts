import { t } from '@lingui/core/macro'

/**
 * Honesty helpers for record pages that show the latest page of a list
 * (relations, merged timelines): what a cut list may claim, and where a
 * merged timeline stops being complete.
 */

/**
 * What a relation can say about an open-work count it shows only part of:
 * the number it lists, the true total when known, and whether that total is
 * exact (every row was loaded, or the per-status totals answered) or only a
 * floor taken from the latest page.
 */
export type OpenWorkCount = {
  /** Rows the panel lists. */
  shown: number
  /** Open records the loaded page holds. */
  onPage: number
  /** The exact open total, when known. */
  total: number | undefined
  /** The page held only the newest `pageSize` records, not all of them. */
  partialPage: boolean
  pageSize: number
}

/**
 * The line under a cut list of open work, or null when the list is the
 * whole truth. Never states an absence the data does not prove.
 *
 * - exact total above what is listed: "3 de 7 em andamento";
 * - no exact total, page cut: "... entre os 10 registros mais recentes;
 *   pode haver mais" (a floor, said as one);
 * - everything listed: null.
 */
export function openWorkDisclosure(
  count: OpenWorkCount,
  noun: { one: string; many: string },
): string | null {
  const { shown, onPage, total, partialPage, pageSize } = count
  if (total !== undefined) {
    if (total <= shown) return null
    const name = total === 1 ? noun.one : noun.many
    return shown > 0
      ? t`${shown} de ${total} ${name} em andamento`
      : t`${total} ${name} em andamento`
  }
  if (partialPage) {
    const listed = onPage > shown ? `${shown} de ${onPage}` : `${onPage}`
    return onPage > 0
      ? t`${listed} em andamento entre os ${pageSize} registros mais recentes; pode haver mais`
      : t`Nada em andamento entre os ${pageSize} registros mais recentes; pode haver mais antigos`
  }
  return onPage > shown ? t`${shown} de ${onPage} em andamento` : null
}

/** One paged source merged into a timeline. */
export type TimelineSourceCoverage = {
  /** The list-order date of each loaded row (`createdAt`, `openedAt`...). */
  dates: ReadonlyArray<string | null | undefined>
  /** The page held every row the source has. */
  complete: boolean
}

/**
 * The instant before which a merged timeline is no longer complete: the
 * newest of the oldest dates among the sources that did not load every row.
 * Older than this, one source has events the page did not bring, so the
 * timeline stops there instead of showing a false gap. Null when every
 * source is complete.
 */
export function timelineCoverageCutoff(
  sources: ReadonlyArray<TimelineSourceCoverage>,
): number | null {
  let cutoff: number | null = null
  for (const source of sources) {
    if (source.complete) continue
    let oldest = Number.POSITIVE_INFINITY
    for (const date of source.dates) {
      const at = Date.parse(date ?? '')
      if (Number.isFinite(at) && at < oldest) oldest = at
    }
    if (!Number.isFinite(oldest)) continue
    if (cutoff === null || oldest > cutoff) cutoff = oldest
  }
  return cutoff
}

/** The events at or after the cutoff, and how many were left out. */
export function cutTimelineAt<T>(
  entries: ReadonlyArray<T>,
  at: (entry: T) => string | Date,
  cutoff: number | null,
): { kept: T[]; dropped: number } {
  if (cutoff === null) return { kept: [...entries], dropped: 0 }
  const kept = entries.filter((entry) => {
    const time = new Date(at(entry)).getTime()
    return !Number.isFinite(time) || time >= cutoff
  })
  return { kept, dropped: entries.length - kept.length }
}
