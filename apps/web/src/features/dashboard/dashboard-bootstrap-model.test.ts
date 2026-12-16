import { describe, expect, it } from 'vitest'

import { getDashboardBootstrapState } from './dashboard-bootstrap-model'

describe('getDashboardBootstrapState', () => {
  it('prefers a stored lab organization and blocks child routes while switching context', () => {
    const state = getDashboardBootstrapState({
      organizations: [{ id: 'lab-1' }, { id: 'lab-2' }],
      activeOrganization: { id: 'lab-1' },
      storedOrganizationId: 'lab-2',
      organizationsLoading: false,
      activeOrganizationLoading: false,
      pathname: '/dashboard/jobs',
    })

    expect(state.preferredDashboardOrganization?.id).toBe('lab-2')
    expect(state.needsDashboardOrgSwitch).toBe(true)
    expect(state.isContextSwitching).toBe(true)
    expect(state.shouldBlockChildRoutes).toBe(true)
  })

  it("uses the active laboratory when the stored organization is not one of the account's laboratories", () => {
    const state = getDashboardBootstrapState({
      organizations: [{ id: 'lab-1' }],
      activeOrganization: { id: 'lab-1' },
      storedOrganizationId: 'lab-removed',
      organizationsLoading: false,
      activeOrganizationLoading: false,
      pathname: '/dashboard',
    })

    expect(state.storedLabOrganization).toBeNull()
    expect(state.preferredDashboardOrganization?.id).toBe('lab-1')
    expect(state.needsDashboardOrgSwitch).toBe(false)
    expect(state.shouldBlockChildRoutes).toBe(false)
  })

  it('shows onboarding only after loading an account with no organizations', () => {
    const state = getDashboardBootstrapState({
      organizations: [],
      activeOrganization: null,
      storedOrganizationId: null,
      organizationsLoading: false,
      activeOrganizationLoading: false,
      pathname: '/dashboard',
    })

    expect(state.shouldShowOnboarding).toBe(true)
    expect(state.hasLabAccess).toBe(false)
  })

  it('does not show terminal access states while organization data is loading', () => {
    const state = getDashboardBootstrapState({
      organizations: undefined,
      activeOrganization: undefined,
      storedOrganizationId: null,
      organizationsLoading: true,
      activeOrganizationLoading: true,
      pathname: '/dashboard/jobs',
    })

    expect(state.isBootstrappingContext).toBe(true)
    expect(state.shouldBlockChildRoutes).toBe(true)
    expect(state.shouldShowOnboarding).toBe(false)
  })
})
