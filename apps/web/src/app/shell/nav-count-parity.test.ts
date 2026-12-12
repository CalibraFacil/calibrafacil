import { IN_FLIGHT_JOB_STATUSES } from '@calibra-facil/schemas'
import { describe, expect, it } from 'vitest'

import {
  listNavViews,
  navViewHref,
  type NavView,
} from '@/app/router/route-meta'
import {
  BREAKDOWN_JOB_STATUSES,
  type DashboardNavCountSource,
} from '@/app/router/route-registry'
import { jobsListQueryInputFromUrl } from '@/features/jobs/queries'
import { methodsListQueryInputFromUrl } from '@/features/methods/queries'
import { competencesListQueryInputFromUrl } from '@/features/personnel/queries'
import {
  capaListInputFromUrl,
  nonConformanceListInputFromUrl,
} from '@/features/quality/queries'
import { standardsListQueryInputFromUrl } from '@/features/standards/queries'
import { validateTechnicianSearch } from '@/lib/technician-scope'

import { listCountFilter, listCountRequest } from './list-counts'

/**
 * Count ↔ list parity: every number in the views panel must be the total of
 * the rows its link opens. A failure here is a count that promises more (or
 * fewer) rows than the list shows.
 */

type StatsField = Extract<DashboardNavCountSource, { from: 'stats' }>['field']

/**
 * The list filter each aggregate field is defined by (the API's query and the
 * list's filter share one condition). A stats-counted view must open exactly
 * this route and filter.
 */
const STATS_FIELD_FILTERS: Record<
  StatsField,
  { to: string; search: Record<string, string>; why: string }
> = {
  overdueJobs: {
    to: '/dashboard/jobs',
    search: { due: 'overdue' },
    why: 'jobs.list overdue=true uses the same open-and-past-due rule',
  },
  expiringStandards: {
    to: '/dashboard/standards',
    search: { status: 'EXPIRING' },
    why: 'EXPIRING maps to ACTIVE + expiringWithinDays, the aggregate window',
  },
  capasOverdue: {
    to: '/dashboard/capa',
    search: { overdue: 'true' },
    why: 'capa.list overdue=true uses capaOverdueCondition, as the aggregate',
  },
  competencesPendingEvaluation: {
    to: '/dashboard/personnel',
    search: { status: 'PENDING_EVALUATION' },
    why: 'the aggregate counts the PENDING_EVALUATION competences',
  },
  ptPlanOverdue: {
    to: '/dashboard/proficiency-tests/plan',
    search: {},
    why: 'the plan page has no filter; its header states the overdue items, the same number',
  },
}

/** The URL readers of the filtered lists the views open (what the page parses). */
const LIST_READERS: Record<string, (url: URL) => Record<string, unknown>> = {
  '/dashboard/standards': (url) => standardsListQueryInputFromUrl('', url),
  '/dashboard/methods': (url) => methodsListQueryInputFromUrl('', url),
  '/dashboard/personnel': (url) => competencesListQueryInputFromUrl('', url),
  '/dashboard/nc': (url) => nonConformanceListInputFromUrl('', url),
  '/dashboard/capa': (url) => capaListInputFromUrl('', url),
  '/dashboard/jobs': (url) => jobsListQueryInputFromUrl('', url),
}

const viewUrl = (view: NavView) =>
  new URL(navViewHref(view), 'https://calibra.invalid')

const counted = listNavViews().filter((view) => view.count)

describe('views panel count ↔ list parity', () => {
  it.each(counted.map((view) => [view.id, view] as const))(
    '%s counts the rows its link opens',
    (_id, view) => {
      const source = view.count
      if (!source) throw new Error('filtered above')
      switch (source.from) {
        case 'list': {
          const request = listCountRequest(view)
          expect(
            request,
            'a list-counted view must open a counted list',
          ).not.toBeNull()
          if (!request) return
          // The count reads the view's URL with the list's own reader, so
          // every filter of the link must survive that reader.
          expect(listCountFilter(request)).toEqual(view.search)
          return
        }
        case 'jobStatus':
          expect(view.to).toBe('/dashboard/jobs')
          expect(view.search).toEqual({ status: source.status })
          expect(IN_FLIGHT_JOB_STATUSES).toContain(source.status)
          return
        case 'stats': {
          const definition = STATS_FIELD_FILTERS[source.field]
          expect({ to: view.to, search: view.search }).toEqual({
            to: definition.to,
            search: definition.search,
          })
          return
        }
      }
    },
  )

  it('narrows the breakdown statuses to the ones the aggregate counts', () => {
    expect(new Set(BREAKDOWN_JOB_STATUSES)).toEqual(
      new Set(IN_FLIGHT_JOB_STATUSES),
    )
    expect(IN_FLIGHT_JOB_STATUSES).not.toContain('REJECTED')
  })

  it('opens every filtered view on a list that accepts its filter', () => {
    for (const view of listNavViews()) {
      // `view` picks how the page draws the list (the jobs board,
      // `?view=board`), not which rows it holds: not a filter.
      const { view: _presentation, ...filters } = view.search
      const keys = Object.keys(filters)
      if (keys.length === 0) continue
      const url = viewUrl(view)
      const request = listCountRequest(view)
      if (request) {
        expect(listCountFilter(request), view.id).toEqual(filters)
        continue
      }
      const read = LIST_READERS[view.to]
      expect(read, `${view.id}: no URL reader for ${view.to}`).toBeDefined()
      if (!read) continue
      const parsed = read(url)
      for (const [key, value] of Object.entries(filters)) {
        // Each list names its status filter `statusFilter`; capa's overdue
        // flag is `overdueFilter`.
        const field = key === 'status' ? 'statusFilter' : `${key}Filter`
        const parsedValue = parsed[field] ?? parsed[key]
        expect(String(parsedValue), `${view.id}: ${key}`).toBe(
          key === 'overdue' ? 'true' : value,
        )
      }
    }
  })

  it('keeps `technician=me` through the jobs and service-order routes', () => {
    expect(
      validateTechnicianSearch({ status: 'REJECTED', technician: 'me' }),
    ).toEqual({ status: 'REJECTED', technician: 'me' })
    // An unknown scope is dropped, never passed on as a user id.
    expect(validateTechnicianSearch({ technician: 'user-42' })).toEqual({})
    const scoped = listNavViews().filter(
      (view) => view.search.technician === 'me',
    )
    expect(scoped.map((view) => view.id)).toEqual([
      'work-returned',
      'work-in-progress',
      'work-drafts',
      'work-so-evaluation',
    ])
    for (const view of scoped) {
      expect(['/dashboard/jobs', '/dashboard/service-orders']).toContain(
        view.to,
      )
      expect(view.count).toEqual({ from: 'list' })
    }
  })
})
