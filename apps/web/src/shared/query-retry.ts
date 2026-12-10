import { shouldRetryQuery } from '@/app/session-expiry'

/** A 4xx answer: the request itself is wrong (a bad id), asking again cannot help. */
function isClientError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const status: unknown = Reflect.get(error, 'status')
  // 408 (timeout) and 429 (rate limit) are the two 4xx that a retry can fix.
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  )
}

/**
 * Retry rule for a record's own query (`/capa/:id`, a competence, a chart): the
 * default rule (never a 401, three attempts) minus the 4xx answers. A bad id
 * answers 404 at once; retrying it kept the page on its skeleton for ~7 s before
 * the "not found" state showed.
 */
// `error: Error` (TanStack's default error type) keeps the query's `error` typed.
export function shouldRetryDetailQuery(failureCount: number, error: Error) {
  return !isClientError(error) && shouldRetryQuery(failureCount, error)
}
