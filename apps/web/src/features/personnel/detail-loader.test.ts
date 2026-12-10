import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

const apiMocks = vi.hoisted(() => ({ get: vi.fn(), auditLog: vi.fn() }))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    competences: { get: apiMocks.get, auditLog: apiMocks.auditLog },
  },
}))

import {
  competenceAuditLogQueryOptions,
  competenceDetailQueryOptions,
  loadCompetenceAuditData,
  loadCompetenceDetailData,
} from './queries'

function notFound(): Error {
  return Object.assign(new Error('Competência não encontrada'), {
    status: 404,
  })
}

function queryClient() {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

describe('competence detail routes with an unknown id', () => {
  it('the route loaders wait for the record but do not throw its 404', async () => {
    apiMocks.get.mockRejectedValue(notFound())
    apiMocks.auditLog.mockRejectedValue(notFound())
    const client = queryClient()
    // A throwing loader would put the router's generic error screen in place of
    // the page's own "não foi possível carregar" state.
    await expect(
      loadCompetenceDetailData(client, '999999'),
    ).resolves.toBeUndefined()
    await expect(
      loadCompetenceAuditData(client, '999999'),
    ).resolves.toBeUndefined()
    expect(apiMocks.get).toHaveBeenCalled()
    expect(client.getQueryState(['competence', '999999'])?.status).toBe('error')
  })

  it('the record queries do not retry a 404, but do retry a server failure', () => {
    for (const options of [
      competenceDetailQueryOptions('1'),
      competenceAuditLogQueryOptions('1'),
    ]) {
      const retry = options.retry
      if (typeof retry !== 'function') throw new Error('retry rule missing')
      expect(retry(0, notFound())).toBe(false)
      expect(retry(0, Object.assign(new Error('boom'), { status: 500 }))).toBe(
        true,
      )
    }
  })
})
