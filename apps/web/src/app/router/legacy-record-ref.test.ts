import { describe, expect, it, vi } from 'vitest'
import { isRedirect } from '@tanstack/react-router'

import {
  pathWithRecordRef,
  publicIdForLegacyRef,
  redirectLegacyRecordRef,
} from './legacy-record-ref'

const PUBLIC_ID = '0f8fad5b-d9cb-469f-a165-70867728950e'

describe('publicIdForLegacyRef', () => {
  it('asks nothing for a URL that already has the public id', async () => {
    const load = vi.fn()

    expect(await publicIdForLegacyRef(PUBLIC_ID, load)).toBeNull()
    expect(load).not.toHaveBeenCalled()
  })

  it("resolves a numeric id, a code or a slug to the record's public id", async () => {
    const load = vi.fn(async () => ({ publicId: PUBLIC_ID }))

    expect(await publicIdForLegacyRef('2', load)).toBe(PUBLIC_ID)
    expect(await publicIdForLegacyRef('CAL-2026-0001', load)).toBe(PUBLIC_ID)
    expect(load).toHaveBeenCalledWith('2')
  })

  it('leaves the URL alone when the record is missing or not in this lab', async () => {
    const load = vi.fn(async () => {
      throw new Error('404')
    })

    expect(await publicIdForLegacyRef('2', load)).toBeNull()
  })

  it('leaves the URL alone when the answer has no public id (an old desktop row)', async () => {
    expect(
      await publicIdForLegacyRef('2', async () => ({ publicId: '2' })),
    ).toBeNull()
  })
})

describe('pathWithRecordRef', () => {
  it('swaps only the record segment and keeps the sub-route', () => {
    expect(
      pathWithRecordRef('/dashboard/clients/2/assets', '2', PUBLIC_ID),
    ).toBe(`/dashboard/clients/${PUBLIC_ID}/assets`)
  })

  it('matches an encoded code', () => {
    expect(
      pathWithRecordRef(
        '/dashboard/jobs/R-0001%2F2026',
        'R-0001/2026',
        PUBLIC_ID,
      ),
    ).toBe(`/dashboard/jobs/${PUBLIC_ID}`)
  })
})

describe('redirectLegacyRecordRef', () => {
  it('redirects an old URL to the public id, replacing the history entry and keeping the search', async () => {
    const thrown = await redirectLegacyRecordRef({
      ref: '2',
      load: async () => ({ publicId: PUBLIC_ID }),
      location: {
        pathname: '/dashboard/requests/2',
        searchStr: '?tab=items',
        hash: '',
      },
    }).catch((error: unknown) => error)

    expect(isRedirect(thrown)).toBe(true)
    if (!isRedirect(thrown)) return
    expect(thrown.options.href).toBe(
      `/dashboard/requests/${PUBLIC_ID}?tab=items`,
    )
    expect(thrown.options.replace).toBe(true)
  })

  it('does not redirect a URL that already uses the public id', async () => {
    await expect(
      redirectLegacyRecordRef({
        ref: PUBLIC_ID,
        load: async () => ({ publicId: PUBLIC_ID }),
        location: {
          pathname: `/dashboard/requests/${PUBLIC_ID}`,
          searchStr: '',
          hash: '',
        },
      }),
    ).resolves.toBeUndefined()
  })
})
