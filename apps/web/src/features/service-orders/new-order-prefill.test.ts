import { describe, expect, it } from 'vitest'

import { parseNewServiceOrderSearch } from './new-order-prefill'

describe('parseNewServiceOrderSearch', () => {
  it('keeps a customer and its instrument', () => {
    expect(parseNewServiceOrderSearch({ customerId: '4', assetId: 9 })).toEqual(
      { customerId: 4, assetId: 9 },
    )
  })

  it('drops invalid values and an instrument without its customer', () => {
    expect(parseNewServiceOrderSearch({})).toEqual({})
    expect(parseNewServiceOrderSearch({ customerId: 'x', assetId: 9 })).toEqual(
      {},
    )
    expect(
      parseNewServiceOrderSearch({ customerId: 2, assetId: '-1' }),
    ).toEqual({ customerId: 2 })
  })
})
