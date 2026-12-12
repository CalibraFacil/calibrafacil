import { describe, expect, it } from 'vitest'

import { validateCertificatesSearch } from './search'

describe('validateCertificatesSearch', () => {
  it('keeps a known view, the search text, a page and a peek id', () => {
    expect(
      validateCertificatesSearch({
        tab: 'superseded',
        query: '  0412/2026 ',
        page: '3',
        peek: 'CAL-2026-0125',
      }),
    ).toEqual({
      tab: 'superseded',
      query: '0412/2026',
      page: 3,
      peek: 'CAL-2026-0125',
    })
  })

  it('drops the defaults and anything it does not know', () => {
    expect(
      validateCertificatesSearch({
        tab: 'issued',
        query: '   ',
        page: 1,
        status: 'APPROVED',
      }),
    ).toEqual({})
  })

  it('reads a bad value as its default', () => {
    expect(
      validateCertificatesSearch({
        tab: 'withdrawn',
        page: '-2',
        peek: '<script>',
      }),
    ).toEqual({})
  })
})
