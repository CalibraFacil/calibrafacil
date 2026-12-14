import { describe, expect, it } from 'vitest'

import {
  findActiveNavView,
  listNavViews,
  moduleForRoute,
  navAudienceFor,
  navViewHref,
  resolveNavModules,
  resolveNavViews,
  type DashboardAudience,
  type NavAccess,
} from './route-meta'
import {
  dashboardNavModules,
  getDashboardRouteTitle,
  listDashboardRouteIds,
  listTitledDashboardRoutes,
} from './route-registry'

const as = (
  audience: DashboardAudience,
  canAccessFinance = audience === 'manager',
): NavAccess => ({ audience, canAccessFinance })

const railIds = (access: NavAccess) =>
  resolveNavModules(access).map((module) => module.id)

describe('module rail (spec §2.5)', () => {
  it('shows each role only its modules', () => {
    expect(railIds(as('manager'))).toEqual([
      'work',
      'operation',
      'registers',
      'laboratory',
      'quality',
      'finance',
      'reports',
      'settings',
    ])
    expect(railIds(as('technician'))).toEqual([
      'work',
      'operation',
      'registers',
      'laboratory',
      'quality',
      'settings',
    ])
    expect(railIds(as('operator'))).toEqual([
      'work',
      'operation',
      'registers',
      'laboratory',
      'settings',
    ])
    expect(railIds(as('member'))).toEqual([
      'work',
      'operation',
      'registers',
      'settings',
    ])
  })

  it('puts Financeiro behind the finance module even for managers', () => {
    expect(railIds(as('manager', false))).not.toContain('finance')
  })

  it('gives every module its own G chord', () => {
    const chords = Object.values(dashboardNavModules).map(
      (module) => module.chord,
    )
    expect(new Set(chords).size).toBe(chords.length)
    expect(dashboardNavModules.work.chord).toBe('m')
    expect(dashboardNavModules.operation.chord).toBe('o')
    expect(dashboardNavModules.registers.chord).toBe('c')
  })

  it('maps roles to audiences without inventing new ones', () => {
    expect(navAudienceFor('owner', true)).toBe('manager')
    expect(navAudienceFor('technician', false)).toBe('technician')
    expect(navAudienceFor('operator', false)).toBe('operator')
    expect(navAudienceFor('member', false)).toBe('member')
    expect(navAudienceFor('client_user', false)).toBe('member')
  })
})

describe('views panel', () => {
  it('links every view to a registered route', () => {
    const ids = new Set<string>(listDashboardRouteIds())
    expect(listNavViews().filter((view) => !ids.has(view.to))).toEqual([])
  })

  it('takes a register label from the registry', () => {
    const operation = resolveNavViews('operation', as('manager'))
    const visits = operation.find((view) => view.id === 'op-visits')
    expect(visits?.label).toBe(getDashboardRouteTitle('/dashboard/visits'))
  })

  it('keeps Entrada from technicians and catalogue registers from technicians', () => {
    const tech = resolveNavViews('operation', as('technician')).map(
      (view) => view.id,
    )
    expect(tech).not.toContain('op-triage')
    expect(tech).toContain('op-bench')
    const registers = resolveNavViews('registers', as('technician')).map(
      (view) => view.id,
    )
    expect(registers).not.toContain('reg-services')
    expect(registers).not.toContain('reg-materials')
    expect(
      resolveNavViews('registers', as('operator')).map((view) => view.id),
    ).toContain('reg-services')
  })

  it('shows nothing for a module the role cannot see', () => {
    expect(resolveNavViews('finance', as('technician'))).toEqual([])
    expect(resolveNavViews('quality', as('operator'))).toEqual([])
  })

  it('gives Meu trabalho role queues', () => {
    const ids = (audience: DashboardAudience) =>
      resolveNavViews('work', as(audience)).map((view) => view.id)
    expect(ids('manager')).toContain('work-review')
    expect(ids('technician')).toContain('work-returned')
    expect(ids('technician')).not.toContain('work-review')
    expect(ids('operator')).toContain('work-triage')
    expect(ids('member')).toEqual(['work-home'])
  })

  it('builds the href with the view filter', () => {
    expect(
      navViewHref({ to: '/dashboard/jobs', search: { status: 'REVIEW' } }),
    ).toBe('/dashboard/jobs?status=REVIEW')
    expect(navViewHref({ to: '/dashboard/clients', search: {} })).toBe(
      '/dashboard/clients',
    )
  })
})

describe('route → module', () => {
  it('places every titled route in a module by path', () => {
    expect(moduleForRoute('/dashboard/')).toBe('work')
    expect(moduleForRoute('/dashboard/jobs/$id/execute')).toBe('operation')
    expect(moduleForRoute('/dashboard/clients/groups/$groupId')).toBe(
      'registers',
    )
    expect(moduleForRoute('/dashboard/standards/composition-profiles')).toBe(
      'laboratory',
    )
    expect(moduleForRoute('/dashboard/spc/$id')).toBe('quality')
    expect(moduleForRoute('/dashboard/finance/contracts/$id')).toBe('finance')
    expect(moduleForRoute('/dashboard/settings/profile')).toBe('settings')
    // A prefix only matches whole segments.
    expect(moduleForRoute('/dashboard/services')).toBe('registers')
    expect(moduleForRoute('/dashboard/service-orders/$publicId')).toBe(
      'operation',
    )
  })

  it('leaves no titled route to the fallback by accident', () => {
    const unplaced = listTitledDashboardRoutes()
      .map(([to]) => to)
      .filter(
        (to) =>
          moduleForRoute(to) === 'work' &&
          to !== '/dashboard' &&
          !to.startsWith('/dashboard/sync') &&
          // Decisões is Meu trabalho's approver queue, placed there by name.
          to !== '/dashboard/review' &&
          to !== '/dashboard/inbox' &&
          // The results page of ⌘K belongs to no module: it opens from any.
          to !== '/dashboard/search',
      )
    expect(unplaced).toEqual([])
  })
})

describe('active view', () => {
  const operation = resolveNavViews('operation', as('manager'))

  it('prefers the view whose filter matches', () => {
    expect(
      findActiveNavView(operation, {
        routeId: '/dashboard/jobs/',
        search: { status: 'REVIEW', page: 2 },
      })?.id,
    ).toBe('op-review')
    expect(
      findActiveNavView(operation, { routeId: '/dashboard/jobs/', search: {} })
        ?.id,
    ).toBe('op-jobs')
    expect(
      findActiveNavView(operation, {
        routeId: '/dashboard/jobs/',
        search: { due: 'overdue' },
      })?.id,
    ).toBe('op-overdue')
  })

  it('lights the register of a record page', () => {
    expect(
      findActiveNavView(operation, {
        routeId: '/dashboard/jobs/$id',
        search: {},
      })?.id,
    ).toBe('op-jobs')
    const registers = resolveNavViews('registers', as('manager'))
    expect(
      findActiveNavView(registers, {
        routeId: '/dashboard/clients/groups/$groupId/overview',
        search: {},
      })?.id,
    ).toBe('reg-groups')
    expect(
      findActiveNavView(registers, {
        routeId: '/dashboard/clients/$id/assets',
        search: {},
      })?.id,
    ).toBe('reg-clients')
  })

  it('lights the module home for a page no other view owns', () => {
    const finance = resolveNavViews('finance', as('manager'))
    expect(
      findActiveNavView(finance, {
        routeId: '/dashboard/finance/documents/$id',
        search: {},
      })?.id,
    ).toBe('fin-home')
    const work = resolveNavViews('work', as('manager'))
    expect(
      findActiveNavView(work, {
        routeId: '/dashboard/sync/conflicts',
        search: {},
      })?.id,
    ).toBe('work-home')
  })

  it("lights a technician's own queue, not the lab-wide one", () => {
    const work = resolveNavViews('work', as('technician'))
    expect(
      findActiveNavView(work, {
        routeId: '/dashboard/jobs/',
        search: { status: 'REJECTED', technician: 'me' },
      })?.id,
    ).toBe('work-returned')
    expect(
      findActiveNavView(work, {
        routeId: '/dashboard/jobs/',
        search: { status: 'REJECTED' },
      }),
    ).toBeUndefined()
  })
})
