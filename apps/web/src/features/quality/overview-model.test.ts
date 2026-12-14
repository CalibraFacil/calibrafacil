import { describe, expect, it } from 'vitest'

import {
  listNavViews,
  navViewHref,
  resolveNavViews,
  type NavAccess,
} from '@/app/router/route-meta'
import { dashboardNavModules } from '@/app/router/route-registry'

import {
  chainOriginLabel,
  openChainRows,
  QUALITY_OVERVIEW_VIEW_IDS,
  qualityOverviewFigures,
  SPC_SIGNAL_FIGURES,
  spcSignalHref,
} from './overview-model'

function visibleFor(audience: NavAccess['audience']) {
  const access: NavAccess = { audience, canAccessFinance: false }
  return [
    ...resolveNavViews('quality', access),
    ...resolveNavViews('laboratory', access),
  ]
}

describe('quality overview figures', () => {
  it('are the views panel views themselves: same link and count source (parity)', () => {
    const registry = new Map(listNavViews().map((view) => [view.id, view]))
    const figures = qualityOverviewFigures(visibleFor('manager'))
    expect(figures.map((figure) => figure.id)).toEqual([
      ...QUALITY_OVERVIEW_VIEW_IDS,
    ])
    for (const figure of figures) {
      const view = registry.get(figure.id)
      expect(view, figure.id).toBeDefined()
      expect(navViewHref(figure)).toBe(navViewHref(view ?? figure))
      expect(figure.count).toEqual(view?.count)
      expect(figure.kind).toBe('queue')
      expect(figure.count).toBeDefined()
    }
  })

  it('shows only the views the role sees in the panel', () => {
    const ids = qualityOverviewFigures(visibleFor('technician')).map(
      (figure) => figure.id,
    )
    expect(ids).not.toContain('lab-competences')
    expect(ids).toContain('q-nc-disposition')
    expect(qualityOverviewFigures(visibleFor('member'))).toEqual([])
  })

  it('counts each SPC signal from the list under the status it links to', () => {
    for (const figure of SPC_SIGNAL_FIGURES) {
      const url = new URL(spcSignalHref(figure.status), 'https://x.invalid')
      expect(url.pathname).toBe('/dashboard/spc')
      expect(url.searchParams.get('status')).toBe(figure.status)
    }
  })

  it('is the Qualidade module home', () => {
    expect(dashboardNavModules.quality.home).toBe('/dashboard/quality')
    const home = listNavViews().find((view) => view.id === 'q-home')
    expect(home).toMatchObject({ kind: 'home', to: '/dashboard/quality' })
  })
})

describe('openChainRows', () => {
  const row = (
    id: number,
    status: 'open' | 'under_review' | 'resolved',
    detectedAt: string,
  ) => ({
    id,
    publicId: `nc-${id}`,
    ncNumber: `NC-${id}`,
    jobId: null,
    jobPublicId: null,
    type: 'work' as const,
    description: 'x',
    detectedBy: 'u',
    detectedAt,
    disposition: null,
    dispositionJustification: null,
    dispositionApprovedBy: null,
    dispositionApprovedAt: null,
    correctionTaken: null,
    resolvedAt: null,
    resolvedBy: null,
    status,
    capaId: null,
    capaPublicId: null,
    createdAt: detectedAt,
    updatedAt: detectedAt,
    detectedByName: null,
    ageDays: 1,
  })

  it('merges the two reads, oldest first, once each, never a resolved NC', () => {
    const rows = openChainRows(
      [
        row(2, 'open', '2026-12-03T00:00:00Z'),
        row(1, 'open', '2026-12-01T00:00:00Z'),
      ],
      [
        row(2, 'under_review', '2026-12-03T00:00:00Z'),
        row(3, 'resolved', '2026-11-01T00:00:00Z'),
      ],
      undefined,
    )
    expect(rows.map((item) => item.id)).toEqual([1, 2])
  })
})

describe('chainOriginLabel', () => {
  it('names the NC type, and the calibration it came from', () => {
    expect(chainOriginLabel({ jobId: 12, type: 'out_of_tolerance' })).toBe(
      'Calibração · fora de tolerância',
    )
    expect(chainOriginLabel({ jobId: null, type: 'documentation' })).toBe(
      'Documentação',
    )
  })
})
