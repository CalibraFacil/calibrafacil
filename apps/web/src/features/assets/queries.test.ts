import { describe, expect, it } from 'vitest'

import { assetsListQueryInputFromUrl, assetsListQueryOptions } from './queries'

describe('assets feature queries', () => {
  it('derives list input from URL filters', () => {
    expect(
      assetsListQueryInputFromUrl(
        'org-1',
        new URL(
          'https://app.example.test/dashboard/assets?page=3&query=BAL&status=ACTIVE&customerId=7',
        ),
      ),
    ).toEqual({
      organizationId: 'org-1',
      page: 3,
      limit: 20,
      search: 'BAL',
      statusFilter: 'ACTIVE',
      customerId: 7,
      assetTypeId: null,
    })
  })

  it('ignores invalid URL filters', () => {
    expect(
      assetsListQueryInputFromUrl(
        'org-1',
        new URL(
          'https://app.example.test/dashboard/assets?page=-1&status=UNKNOWN&customerId=NaN',
        ),
      ),
    ).toEqual({
      organizationId: 'org-1',
      page: 1,
      limit: 20,
      search: '',
      statusFilter: '',
      customerId: null,
      assetTypeId: null,
    })
  })

  it('adds the asset type to the list key only when it filters', () => {
    const input = {
      organizationId: 'org-1',
      page: 1,
      limit: 20,
      search: '',
      statusFilter: '' as const,
      customerId: null,
    }
    expect(assetsListQueryOptions(input).queryKey).toHaveLength(7)
    expect(
      assetsListQueryOptions({ ...input, assetTypeId: 9 }).queryKey,
    ).toEqual(['assets', 'org-1', 1, 20, '', '', null, 9])
  })

  it('reads the asset type filter from the URL', () => {
    expect(
      assetsListQueryInputFromUrl(
        'org-1',
        new URL('https://app.example.test/dashboard/assets?assetTypeId=5'),
      ).assetTypeId,
    ).toBe(5)
  })
})
