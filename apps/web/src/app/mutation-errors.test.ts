import { describe, expect, it, vi } from 'vitest'
import {
  MutationCache,
  QueryClient,
  QueryObserver,
} from '@tanstack/react-query'

import { refreshAfterRejectedMutation } from './mutation-errors'

function apiError(message: string, status: number) {
  return Object.assign(new Error(message), { status })
}

function clientWithWatchedQuery() {
  const queryFn = vi.fn(async () => ({ status: 'PENDING' }))
  const client: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
      onError: refreshAfterRejectedMutation(() => client),
    }),
  })
  const observer = new QueryObserver(client, {
    queryKey: ['calibration-request', '1'],
    queryFn,
  })
  const unsubscribe = observer.subscribe(() => undefined)
  return { client, queryFn, unsubscribe }
}

async function failMutation(client: QueryClient, error: Error) {
  await client
    .getMutationCache()
    .build(client, {
      mutationFn: async () => {
        throw error
      },
    })
    .execute(undefined)
    .catch(() => undefined)
}

describe('refreshAfterRejectedMutation', () => {
  it('refetches what the page shows when the server refuses a command', async () => {
    const { client, queryFn, unsubscribe } = clientWithWatchedQuery()
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1))

    await failMutation(
      client,
      apiError('Somente solicitações pendentes podem ser aprovadas', 400),
    )

    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2))
    unsubscribe()
  })

  it('leaves the data alone when the request never reached the server', async () => {
    const { client, queryFn, unsubscribe } = clientWithWatchedQuery()
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(1))

    await failMutation(client, apiError('Sem conexão', 0))
    await failMutation(client, new Error('boom'))

    expect(queryFn).toHaveBeenCalledTimes(1)
    unsubscribe()
  })
})
