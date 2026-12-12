/**
 * The `?peek=<id>` search param of a list page: the record previewed in the
 * peek drawer (spec §1.10 "every view is a URL"). The id is the record's route
 * id (`CAL-2026-0125`, an OS public id, an instrument tag slug), so a shared
 * link opens the same preview for whoever follows it, and Back closes it.
 */
export const PEEK_PARAM = 'peek'

// Route ids are slugs, codes or URL-encoded codes: letters, digits and a few
// separators, never spaces or markup. Anything else is a stale or hand-edited
// link, and the list opens without a preview.
const PEEK_ID = /^[\w.~%-]{1,128}$/

/** The peek id a search value carries, or `undefined` when it is not one. */
export function peekIdFrom(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return String(value)
  }
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return PEEK_ID.test(trimmed) ? trimmed : undefined
}

/**
 * Route `validateSearch` step for a list with a peek: keeps every other key
 * (the list reads its own filters) and drops a `peek` value that is not a
 * record id.
 */
export function validatePeekSearch<T extends Record<string, unknown>>(
  search: T,
): T & { peek?: string } {
  const id = peekIdFrom(search.peek)
  if (id !== undefined) return { ...search, peek: id }
  if (!('peek' in search)) return search
  const rest = { ...search }
  delete rest.peek
  return rest
}
