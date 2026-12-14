import { shouldRetryQuery } from '@/app/session-expiry'

function isClientError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const status: unknown = Reflect.get(error, 'status')
  return (
    typeof status === 'number' &&
    status >= 400 &&
    status < 500 &&
    status !== 408 &&
    status !== 429
  )
}

export function shouldRetryDetailQuery(failureCount: number, error: Error) {
  return !isClientError(error) && shouldRetryQuery(failureCount, error)
}
