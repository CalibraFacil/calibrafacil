import { t } from '@lingui/core/macro'

export type OpenWorkCount = {
  shown: number
  onPage: number
  total: number | undefined
  partialPage: boolean
  pageSize: number
}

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

export type TimelineSourceCoverage = {
  dates: ReadonlyArray<string | null | undefined>
  complete: boolean
}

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
