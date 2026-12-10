import { describe, expect, it } from 'vitest'

import { shouldRetryDetailQuery } from './query-retry'

/** What the API client throws: an Error carrying the HTTP status. */
function apiError(status: number): Error {
  return Object.assign(new Error(`HTTP ${status}`), { status })
}

describe('shouldRetryDetailQuery', () => {
  it('does not retry a 404 (a bad id) or any other client error', () => {
    for (const status of [400, 401, 403, 404, 422]) {
      expect(shouldRetryDetailQuery(0, apiError(status))).toBe(false)
    }
  })

  it('retries what can heal: network failures, 5xx, 408 and 429, up to three times', () => {
    for (const error of [
      new Error('offline'),
      apiError(502),
      apiError(408),
      apiError(429),
    ]) {
      expect(shouldRetryDetailQuery(0, error)).toBe(true)
      expect(shouldRetryDetailQuery(2, error)).toBe(true)
      expect(shouldRetryDetailQuery(3, error)).toBe(false)
    }
  })
})
