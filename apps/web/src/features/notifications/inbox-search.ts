export type InboxFilter = 'all' | 'unread'

export type InboxSearch = { filter?: InboxFilter; item?: number }

export function validateInboxSearch(
  search: Record<string, unknown>,
): InboxSearch {
  const filter = search.filter === 'unread' ? 'unread' : undefined
  const raw = search.item
  const item =
    typeof raw === 'number'
      ? raw
      : typeof raw === 'string' && /^\d+$/.test(raw)
        ? Number(raw)
        : undefined
  return {
    ...(filter ? { filter } : {}),
    ...(item !== undefined && Number.isSafeInteger(item) ? { item } : {}),
  }
}
