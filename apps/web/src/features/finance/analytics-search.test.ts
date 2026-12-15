import { describe, expect, it } from 'vitest'

import { validateAnalyticsSearch } from './analytics-search'

describe('validateAnalyticsSearch', () => {
  it('keeps a known tab and drops an unknown one', () => {
    expect(validateAnalyticsSearch({ tab: 'margens' }).tab).toBe('margens')
    expect(validateAnalyticsSearch({ tab: 'bogus' }).tab).toBeUndefined()
  })
})
