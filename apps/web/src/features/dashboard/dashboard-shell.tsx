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
import { CreateDialogsProvider } from '@/features/create-flows/create-dialogs'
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
import { CountryConfirmationPrompt } from './country-confirmation'

export function DashboardLayout() {
  const location = useLocation()
  const leafRouteId = useMatches({
    select: (matches) => matches.at(-1)?.routeId ?? '',
  })
  const focusSurface = useMatches({
    select: (matches) => isFocusRoute(matches.at(-1)?.staticData),
  })
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data: organizations, isPending: organizationsLoading } =
    useListOrganizations()
  const { data: activeOrg, isPending: activeOrgLoading } =
    useActiveOrganization()
  const { data: session } = useSession()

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
        <CreateDialogsProvider>
          {focusSurface ? (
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
                <Outlet key={labZone} />
              )}
            </AppShell>
          )}
          <CommandPalette />
          <CountryConfirmationPrompt />
        </CreateDialogsProvider>
      </CommandPaletteProvider>
    </DashboardContextStateContext.Provider>
  )
}
