import { useMemo } from 'react'
import { Outlet, useLocation, useMatches } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import {
  useActiveOrganization,
  useListOrganizations,
  useSession,
} from '@calibra-facil/auth/client'

import { AppShell } from '@/app/shell/app-shell'
import { CommandPalette } from '@/features/command-palette/command-palette'
import { CommandPaletteProvider } from '@/features/command-palette/command-context'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { DashboardContextStateContext } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { isDesktopOfflineRoute } from '@/runtime/desktop-offline-routes'
import {
  CrossTabScopeSync,
  DashboardLayoutMountMarker,
  DashboardOrgSwitcher,
  DashboardReadyMarker,
  PersistDashboardOrgSelection,
} from './dashboard-org-bootstrap'
import { getStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'
import {
  DashboardLocalPartitionBlockedState,
  DashboardOnboardingState,
  DashboardRestrictedState,
} from './dashboard-access-states'
import {
  resolveLocalPartitionGate,
  useLocalPartition,
} from '@/runtime/use-local-partition'
import { isDesktopRuntime } from '@/runtime/desktop'
import { getDashboardBootstrapState } from './dashboard-bootstrap-model'
import { isFocusRoute } from '@/app/router/focus-route'
import { applyLabTimeZone } from './lab-time-zone'
import { useDesktopLabTimeZone } from '@/runtime/desktop-lab-time-zone'

export function DashboardLayout() {
  const location = useLocation()
  // The route that actually rendered (the leaf match), not the URL: `/jobs/new`
  // and `/jobs/$id` share a URL shape but not an offline story.
  const leafRouteId = useMatches({
    select: (matches) => matches.at(-1)?.routeId ?? '',
  })
  // A focus surface (Bench mode) owns the screen: no app shell around it.
  const focusSurface = useMatches({
    select: (matches) => isFocusRoute(matches.at(-1)?.staticData),
  })
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data: organizations, isPending: organizationsLoading } =
    useListOrganizations()
  const { data: activeOrg, isPending: activeOrgLoading } =
    useActiveOrganization()
  const { data: session } = useSession()

  // Every date on screen is read in the active laboratory's zone: set it before
  // the pages under this layout render (the formatters read it when they run).
  // On the desktop offline the cloud's organization is out of reach: the
  // local server's snapshot of it carries the zone.
  const desktopZone = useDesktopLabTimeZone()
  const labZone = applyLabTimeZone({
    timeZone: activeOrg?.timeZone ?? desktopZone,
  })

  const storedOrgId = getStoredDashboardOrganizationId()
  const pathname = location.pathname
  const bootstrapState = getDashboardBootstrapState({
    activeOrganization: activeOrg,
    activeOrganizationLoading: activeOrgLoading,
    organizations,
    organizationsLoading,
    pathname,
    storedOrganizationId: storedOrgId,
  })
  const {
    effectiveActiveOrganizationId,
    isContextSwitching,
    needsDashboardOrgSwitch,
    preferredDashboardOrganization,
    shouldBlockChildRoutes,
    shouldShowOnboarding,
    shouldShowRestricted,
  } = bootstrapState
  const shouldBlockCloudOnlyRoute =
    !shouldBlockChildRoutes &&
    cloudOnlyUnavailable &&
    !isDesktopOfflineRoute(leafRouteId)

  // On desktop, nothing may render until the host has opened the local
  // database belonging to *this* account and organization. Rendering first and
  // asking later is the exposure this guards.
  const localPartition = useLocalPartition({
    userId: session?.user.id,
    organizationId: effectiveActiveOrganizationId,
  })
  const partitionGate = resolveLocalPartitionGate({
    isDesktop: isDesktopRuntime(),
    isPending: localPartition.isPending,
    outcome: localPartition.data,
    error: localPartition.error,
  })

  const dashboardContextValue = useMemo(
    () => ({
      isContextSwitching,
      activeOrganizationId: effectiveActiveOrganizationId,
    }),
    [isContextSwitching, effectiveActiveOrganizationId],
  )

  if (partitionGate.state === 'blocked') {
    return (
      <DashboardLocalPartitionBlockedState message={partitionGate.message} />
    )
  }

  if (shouldShowOnboarding) {
    return <DashboardOnboardingState />
  }

  if (shouldShowRestricted) {
    return <DashboardRestrictedState />
  }

  return (
    <DashboardContextStateContext.Provider value={dashboardContextValue}>
      <DashboardLayoutMountMarker />
      <CrossTabScopeSync />
      {preferredDashboardOrganization ? (
        <PersistDashboardOrgSelection
          key={`persist-${preferredDashboardOrganization.id}`}
          organizationId={preferredDashboardOrganization.id}
        />
      ) : null}
      {needsDashboardOrgSwitch && preferredDashboardOrganization ? (
        <DashboardOrgSwitcher
          key={`switch-${preferredDashboardOrganization.id}`}
          organizationId={preferredDashboardOrganization.id}
        />
      ) : null}
      {!isContextSwitching ? <DashboardReadyMarker /> : null}
      <CommandPaletteProvider>
        {focusSurface ? (
          // The same gates, without the chrome.
          shouldBlockChildRoutes || partitionGate.state === 'pending' ? (
            <main aria-busy="true" className="grid h-dvh place-items-center">
              <Skeleton className="h-8 w-64" />
            </main>
          ) : shouldBlockCloudOnlyRoute ? (
            <main>
              <CloudOnlyOfflineState title={t`Disponível apenas online`} />
            </main>
          ) : (
            <Outlet key={labZone} />
          )
        ) : (
          <AppShell>
            {shouldBlockChildRoutes || partitionGate.state === 'pending' ? (
              <PageContainer aria-busy="true">
                <Skeleton className="h-8 w-64" />
                <Skeleton className="h-28 rounded-2xl" />
                <Skeleton className="h-72 rounded-2xl" />
              </PageContainer>
            ) : shouldBlockCloudOnlyRoute ? (
              <CloudOnlyOfflineState title={t`Disponível apenas online`} />
            ) : (
              // Remounted when the laboratory's zone changes (another
              // laboratory, or a new zone saved in Settings): nothing formatted
              // in the old zone survives in a memo.
              <Outlet key={labZone} />
            )}
          </AppShell>
        )}
        <CommandPalette />
      </CommandPaletteProvider>
    </DashboardContextStateContext.Provider>
  )
}
