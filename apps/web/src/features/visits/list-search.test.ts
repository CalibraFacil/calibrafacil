import { describe, expect, it } from 'vitest'

import { parseVisitsListSearch } from './list-search'

describe('parseVisitsListSearch', () => {
  it('keeps the filters the list understands', () => {
    expect(
      parseVisitsListSearch({
        page: 3,
        status: 'PROPOSED',
        scope: 'unit',
        reschedule: true,
      }),
    ).toEqual({ page: 3, status: 'PROPOSED', scope: 'unit', reschedule: true })
  })

  it('accepts the raw strings of a query string', () => {
    expect(parseVisitsListSearch({ page: '2', reschedule: 'true' })).toEqual({
      page: 2,
      reschedule: true,
    })
  })

  it('drops what it does not know instead of throwing', () => {
    expect(
      parseVisitsListSearch({
        page: -3,
        status: 'nope',
        scope: 'galaxy',
        reschedule: 'maybe',
      }),
    ).toEqual({})
    expect(parseVisitsListSearch({ page: 1.5 })).toEqual({})
  })

  it('leaves the defaults (first page, mine) out of the URL', () => {
    expect(parseVisitsListSearch({ page: 1, scope: 'mine' })).toEqual({})
  })
})
