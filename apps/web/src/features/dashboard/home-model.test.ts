import { describe, expect, it } from 'vitest'

import { listNavViews, navViewHref } from '@/app/router/route-meta'
import { listCountFilter, listCountRequest } from '@/app/shell/list-counts'
import { isNavViewAvailableOffline } from '@/app/shell/offline-views'
import { standardsListQueryInputFromUrl } from '@/features/standards/queries'

import {
  availableLenses,
  homeLayoutFor,
  isSectionAvailableOffline,
  listAllHomeQueueLinks,
  listAllHomeSections,
  mostUrgentJob,
  offlineHomeLayout,
  resolveLens,
  HOME_FIGURES,
  HOME_LENSES,
  type HomeCount,
  type HomeLink,
} from './home-model'

function url(link: HomeLink) {
  return new URL(navViewHref(link), 'https://calibra.invalid')
}

describe('Meu trabalho sections link to exactly the list they show', () => {
  const sections = listAllHomeSections()

  it.each(
    sections
      .filter((section) =>
        ['jobs', 'serviceOrders', 'requests'].includes(section.source.kind),
      )
      .map((section) => [section.id, section] as const),
  )('%s: the list reader keeps every filter of "Ver todos"', (_id, section) => {
    const request = listCountRequest(section.link)
    expect(request).not.toBeNull()
    if (!request) return
    // The rows are this list's first page: a filter the reader dropped would
    // show more rows than the link opens.
    expect(listCountFilter(request)).toEqual(section.link.search)
    expect(request.list).toBe(section.source.kind)
  })

  it.each(
    sections
      .filter((section) => section.source.kind === 'standards')
      .map((section) => [section.id, section] as const),
  )('%s: the standards filter survives the list reader', (_id, section) => {
    const input = standardsListQueryInputFromUrl('org', url(section.link))
    expect(input.statusFilter).toBe(section.link.search.status)
  })

  it("keeps a technician's own queues scoped to them", () => {
    const technician = homeLayoutFor('technician', 'review')
    const own = technician.sections.filter(
      (section) =>
        section.source.kind === 'jobs' ||
        section.source.kind === 'serviceOrders',
    )
    expect(own.map((section) => section.id)).toEqual([
      'returned',
      'in-progress',
      'drafts',
      'so-evaluation',
    ])
    for (const section of own) {
      expect(section.link.search.technician).toBe('me')
    }
  })

  it('opens the same views as the panel queues of the same name', () => {
    // Every Meu trabalho queue of the views panel that the home also shows
    // links to the same URL from both places.
    const panelHrefs = new Set(
      listNavViews()
        .filter((view) => view.module === 'work' && view.kind === 'queue')
        .map((view) => navViewHref(view)),
    )
    const technicianHrefs = homeLayoutFor('technician', 'review')
      .sections.filter((section) => section.column === 'main')
      .map((section) => navViewHref(section.link))
    for (const href of technicianHrefs) expect(panelHrefs).toContain(href)
  })

  it('never offers "Ver todos" on a section no list can show exactly', () => {
    // The visits list has no date filter: today's visits are not a view.
    for (const section of sections) {
      if (section.source.kind === 'visitsToday') {
        expect(section.linked, section.id).toBe(false)
      } else {
        expect(section.linked, section.id).toBeUndefined()
      }
    }
  })
})

describe('home figures count exactly the rows their link opens', () => {
  it.each(Object.entries(HOME_FIGURES))('%s', (_id, figure) => {
    const count: HomeCount = figure.count
    switch (count.from) {
      case 'list': {
        // The `limit=1` total of the link's own list, read with that list's
        // URL reader: every filter of the link must survive it.
        const request = listCountRequest(figure.link)
        expect(
          request,
          'a list-counted figure must open a counted list',
        ).not.toBeNull()
        if (!request) return
        expect(listCountFilter(request)).toEqual(figure.link.search)
        return
      }
      case 'jobStatus':
        expect(figure.link).toEqual({
          to: '/dashboard/jobs',
          search: { status: count.status },
        })
        return
      case 'stats': {
        // The registry's parity test proves each stats-counted panel view
        // opens the filter its field is defined by; the figure reuses a pair.
        const href = navViewHref(figure.link)
        const match = listNavViews().find(
          (view) =>
            view.count?.from === 'stats' &&
            view.count.field === count.field &&
            navViewHref(view) === href,
        )
        expect(match, href).toBeDefined()
        return
      }
    }
  })

  it.each(listAllHomeQueueLinks().map((queue) => [queue.id, queue] as const))(
    '%s: a queue link opens the figure it counts',
    (_id, queue) => {
      if (!queue.figure) return
      expect(queue.link).toEqual(HOME_FIGURES[queue.figure].link)
    },
  )

  it('counts NC without a disposition from the NC list, as the panel does', () => {
    expect(HOME_FIGURES.ncWithoutDisposition.count).toEqual({ from: 'list' })
    const panel = listNavViews().filter(
      (view) => view.to === '/dashboard/nc' && view.kind === 'queue',
    )
    expect(panel.length).toBeGreaterThan(0)
    for (const view of panel) expect(view.count).toEqual({ from: 'list' })
  })
})

describe('role homes', () => {
  it('gives each role its own first section', () => {
    expect(homeLayoutFor('technician', 'review').sections[0]?.id).toBe(
      'returned',
    )
    expect(homeLayoutFor('operator', 'review').sections[0]?.id).toBe('triage')
    expect(homeLayoutFor('manager', 'review').sections[0]?.id).toBe('review')
    expect(homeLayoutFor('member', 'review').sections[0]?.id).toBe(
      'in-progress-lab',
    )
  })

  it('gives every owner/admin lens its own sections', () => {
    const first = HOME_LENSES.map(
      (lens) => homeLayoutFor('manager', lens).sections[0]?.id,
    )
    expect(new Set(first).size).toBe(HOME_LENSES.length)
  })

  it('ignores the lens for roles without lenses', () => {
    expect(homeLayoutFor('technician', 'finance')).toEqual(
      homeLayoutFor('technician', 'review'),
    )
  })
})

describe('lenses', () => {
  it('offers Financeiro only with the finance module', () => {
    expect(availableLenses(true)).toEqual([
      'review',
      'operation',
      'finance',
      'quality',
      'management',
    ])
    expect(availableLenses(false)).not.toContain('finance')
  })

  it('falls back to Revisão for a missing, unknown or unavailable lens', () => {
    expect(resolveLens(null, availableLenses(true))).toBe('review')
    expect(resolveLens('nope', availableLenses(true))).toBe('review')
    expect(resolveLens('finance', availableLenses(false))).toBe('review')
    expect(resolveLens('quality', availableLenses(false))).toBe('quality')
  })
})

describe('offline home (D14)', () => {
  it.each(['technician', 'operator', 'manager', 'member'] as const)(
    '%s: every offline section renders from the device',
    (audience) => {
      const offline = offlineHomeLayout(
        audience,
        homeLayoutFor(audience, 'review'),
      )
      expect(offline.sections.length).toBeGreaterThan(0)
      for (const section of offline.sections) {
        expect(isSectionAvailableOffline(section), section.id).toBe(true)
        expect(isNavViewAvailableOffline(section.link), section.id).toBe(true)
        // The local store ignores `technician=me`: offline never claims "yours".
        expect(section.link.search.technician).toBeUndefined()
      }
    },
  )

  it("names the technician's own queues as online-only instead of hiding them", () => {
    const offline = offlineHomeLayout(
      'technician',
      homeLayoutFor('technician', 'review'),
    )
    expect(offline.sections.map((section) => section.title)).toEqual([
      'Devolvidas neste dispositivo',
      'Em execução neste dispositivo',
      'Rascunhos neste dispositivo',
    ])
    expect(offline.onlineOnly).toEqual(
      expect.arrayContaining([
        'Devolvidas para correção',
        'Agenda de hoje',
        'Padrões a vencer em 30 dias',
        'Avisos',
      ]),
    )
  })

  it('keeps the counter work of an operator on the device', () => {
    const offline = offlineHomeLayout(
      'operator',
      homeLayoutFor('operator', 'review'),
    )
    expect(offline.sections.map((section) => section.link.to)).toContain(
      '/dashboard/service-orders',
    )
    expect(offline.onlineOnly).toContain('Solicitações para triar')
    // Same list and filter on and offline: not "online-only".
    expect(offline.onlineOnly).not.toContain('Prontas para retirada')
  })

  it('never counts a cloud-only section (requests, visits, billing) as offline', () => {
    for (const section of listAllHomeSections()) {
      if (
        section.source.kind === 'jobs' ||
        section.source.kind === 'serviceOrders'
      )
        continue
      expect(isSectionAvailableOffline(section), section.id).toBe(false)
    }
  })
})

const job = (jobId: string, dueDate: string | null, isOverdue = false) => ({
  jobId,
  status: 'X',
  dueDate,
  isOverdue,
})

describe('mostUrgentJob', () => {
  it('puts a returned calibration before anything in execution', () => {
    expect(
      mostUrgentJob({
        returned: [job('CAL-2', null)],
        inProgress: [job('CAL-1', '2026-01-01', true)],
        drafts: [],
      }),
    ).toEqual({ job: job('CAL-2', null), action: 'fix' })
  })

  it('continues the overdue or soonest-due job in execution', () => {
    expect(
      mostUrgentJob({
        returned: [],
        inProgress: [
          job('CAL-3', '2026-12-20'),
          job('CAL-4', null),
          job('CAL-5', '2026-12-12'),
        ],
        drafts: [job('CAL-6', '2026-12-11')],
      })?.job.jobId,
    ).toBe('CAL-5')
    expect(
      mostUrgentJob({
        returned: [],
        inProgress: [job('CAL-3', '2026-12-20'), job('CAL-7', null, true)],
        drafts: [],
      })?.job.jobId,
    ).toBe('CAL-7')
  })

  it('starts a draft when nothing else waits, and is null on an empty bench', () => {
    expect(
      mostUrgentJob({
        returned: [],
        inProgress: [],
        drafts: [job('CAL-8', null)],
      }),
    ).toEqual({ job: job('CAL-8', null), action: 'start' })
    expect(
      mostUrgentJob({ returned: [], inProgress: [], drafts: [] }),
    ).toBeNull()
  })
})
