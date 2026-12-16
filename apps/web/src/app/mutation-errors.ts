import type { QueryClient } from '@tanstack/react-query'

const STALE_STATE_STATUSES = new Set([400, 404, 409, 410, 412, 422])

export function isRejectedByServer(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const status: unknown = Reflect.get(error, 'status')
  return typeof status === 'number' && STALE_STATE_STATUSES.has(status)
}

export function refreshAfterRejectedMutation(
  queryClient: () => QueryClient,
): (error: unknown) => void {
  return (error) => {
    if (!isRejectedByServer(error)) return
    void queryClient().invalidateQueries({ refetchType: 'active' })
  }
}
