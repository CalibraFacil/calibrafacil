export const PEEK_PARAM = 'peek'

const PEEK_ID = /^[\w.~%-]{1,128}$/

export function peekIdFrom(value: unknown): string | undefined {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) {
    return String(value)
  }
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return PEEK_ID.test(trimmed) ? trimmed : undefined
}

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
