import { describe, expect, it } from 'vitest'

import { apiRouteParam, recordRouteId } from './route-identifiers'

describe('apiRouteParam', () => {
  it('preserves slashes through Hono client path interpolation', () => {
    expect(apiRouteParam('R-0001/2026')).toBe('R-0001%252F2026')
  })

  it('normalizes already encoded identifiers before API path encoding', () => {
    expect(apiRouteParam('R-0001%2F2026')).toBe('R-0001%252F2026')
  })

  it('normalizes already double-encoded identifiers before API path encoding', () => {
    expect(apiRouteParam('R-0001%252F2026')).toBe('R-0001%252F2026')
  })

  it('leaves numeric identifiers unchanged', () => {
    expect(apiRouteParam(123)).toBe('123')
  })
})

describe('recordRouteId', () => {
  it("routes by the record's public id, never by its code or database id", () => {
    expect(
      recordRouteId({
        publicId: '0f8fad5b-d9cb-469f-a165-70867728950e',
      }),
    ).toBe('0f8fad5b-d9cb-469f-a165-70867728950e')
  })
})
