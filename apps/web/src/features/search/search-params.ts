import { isSearchType, type SearchType } from './types'

/** The results page's URL state: what was searched and the tab it is on. */
export type SearchPageParams = {
  q?: string
  type?: SearchType
}

/**
 * Route `validateSearch`: a text `q` (trimmed, empty dropped) and a known
 * `type`; anything else in the URL is ignored.
 */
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

/**
 * A register's own list page filtered by the query. Every list that peeks its
 * rows (`listPath`) reads the same `query` search param, so the list holds
 * exactly the rows the count promised, paginated, with its filters.
 */
export function searchListHref(listPath: string, query: string): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('query', q)
  const search = params.toString()
  return search ? `${listPath}?${search}` : listPath
}

/**
 * Where "Ver todos" of a type goes: its register's list when it has one,
 * otherwise the results page on the type's tab.
 */
export function seeAllHref(
  group: { type: SearchType; listPath: string | null },
  query: string,
): string {
  return group.listPath === null
    ? searchPageHref(query, group.type)
    : searchListHref(group.listPath, query)
}

/** The results page for a query, optionally on one type's tab. */
export function searchPageHref(query: string, type?: SearchType): string {
  const params = new URLSearchParams()
  const q = query.trim()
  if (q) params.set('q', q)
  if (type) params.set('type', type)
  const search = params.toString()
  return search ? `/dashboard/search?${search}` : '/dashboard/search'
}
