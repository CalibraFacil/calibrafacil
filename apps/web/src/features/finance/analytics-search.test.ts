import { describe, expect, it } from 'vitest'

import {
  canonicalAnalyticsSearch,
  validateAnalyticsSearch,
} from './analytics-search'

describe('validateAnalyticsSearch', () => {
  it('keeps a known tab and drops an unknown one', () => {
    expect(validateAnalyticsSearch({ tab: 'margens' }).tab).toBe('margens')
    expect(validateAnalyticsSearch({ tab: 'bogus' }).tab).toBeUndefined()
  })

  it('rewrites the earlier ?view= key to a known tab only', () => {
    expect(
      canonicalAnalyticsSearch(validateAnalyticsSearch({ view: 'alertas' })),
    ).toEqual({ tab: 'alertas', class: undefined })
    expect(
      canonicalAnalyticsSearch(validateAnalyticsSearch({ view: 'bogus' })),
    ).toEqual({ tab: undefined, class: undefined })
  })
})
