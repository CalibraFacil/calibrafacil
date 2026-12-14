import { isSearchType, type SearchType } from './types'

export type SearchPageParams = {
  q?: string
  type?: SearchType
}

export function validateSearchPageParams(
  search: Record<string, unknown>,
): SearchPageParams {
  const q = typeof search.q === 'string' ? search.q.trim() : ''
  const type = isSearchType(search.type) ? search.type : undefined
  return {
    ...(q ? { q } : {}),
    ...(type ? { type } : {}),
  }
}

export function searchListHref(listPath: string, query: string): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('query', q)
  const search = params.toString()
  return search ? `${listPath}?${search}` : listPath
}

export function seeAllHref(
  group: { type: SearchType; listPath: string | null },
  query: string,
): string {
  return group.listPath === null
    ? searchPageHref(query, group.type)
    : searchListHref(group.listPath, query)
}

export function searchPageHref(query: string, type?: SearchType): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('q', q)
  if (type) params.set('type', type)
  const search = params.toString()
  return search ? `/dashboard/search?${search}` : '/dashboard/search'
}
