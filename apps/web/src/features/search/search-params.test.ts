import { describe, expect, it } from 'vitest'

import { searchPageHref, validateSearchPageParams } from './search-params'

describe('search page URL state', () => {
  it('keeps a trimmed query and a known type, and drops the rest', () => {
    expect(
      validateSearchPageParams({ q: '  CAL-2026-0125 ', type: 'job' }),
    ).toEqual({
      q: 'CAL-2026-0125',
      type: 'job',
    })
    expect(
      validateSearchPageParams({ q: '   ', type: 'nope', page: 2 }),
    ).toEqual({})
    expect(validateSearchPageParams({ q: 12 })).toEqual({})
  })

  it('builds the link a palette "Ver todos" opens', () => {
    expect(searchPageHref('Marte Indústria', 'customer')).toBe(
      '/dashboard/search?q=Marte+Ind%C3%BAstria&type=customer',
    )
    expect(searchPageHref(' x ')).toBe('/dashboard/search?q=x')
    expect(searchPageHref('')).toBe('/dashboard/search')
  })
})
