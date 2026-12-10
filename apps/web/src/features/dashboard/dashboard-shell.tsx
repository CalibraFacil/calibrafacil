import { useMemo } from 'react'
import { Outlet, useLocation, useMatches } from '@tanstack/react-router'
import {
  useActiveOrganization,
  useListOrganizations,
  useSession,
} from '@calibra-facil/auth/client'

import { AppSidebar } from '@/features/dashboard/components/app-sidebar'
import { CommandPalette } from '@/features/command-palette/command-palette'
import { CommandPaletteProvider } from '@/features/command-palette/command-context'
import { DashboardHeader } from '@/features/dashboard/components/dashboard-header'
import { SidebarMobileAutoClose } from '@/features/dashboard/components/sidebar-mobile-autoclose'
import { SidebarInset, SidebarProvider } from '@calibra-facil/ui/sidebar'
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

export function DashboardLayout() {
  const location = useLocation()
  // The route that actually rendered (the leaf match), not the URL: `/jobs/new`
  // and `/jobs/$id` share a URL shape but not an offline story.
  const leafRouteId = useMatches({
    select: (matches) => matches.at(-1)?.routeId ?? '',
  })
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data: organizations, isPending: organizationsLoading } =
    useListOrganizations()
  const { data: activeOrg, isPending: activeOrgLoading } =
    useActiveOrganization()
  const { data: session } = useSession()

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
        <SidebarProvider>
          <a
            href="#conteudo"
            className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-md focus:ring-2 focus:ring-ring"
          >
            Pular para o conteúdo
          </a>
          <AppSidebar />
          <SidebarMobileAutoClose />
          <SidebarInset className="[--page-gutter:1rem] md:[--page-gutter:1.5rem] lg:[--page-gutter:2rem]">
            <DashboardHeader suspendEntityQueries={isContextSwitching} />
            <main
              id="conteudo"
              tabIndex={-1}
              className="flex-1 space-y-4 px-(--page-gutter) pt-6 pb-10 outline-none lg:pt-8"
            >
              {shouldBlockChildRoutes || partitionGate.state === 'pending' ? (
                <PageContainer aria-busy="true">
                  <Skeleton className="h-8 w-64" />
                  <Skeleton className="h-28 rounded-2xl" />
                  <Skeleton className="h-72 rounded-2xl" />
                </PageContainer>
              ) : shouldBlockCloudOnlyRoute ? (
                <CloudOnlyOfflineState title="Disponível apenas online" />
              ) : (
                <Outlet />
              )}
            </main>
          </SidebarInset>
        </SidebarProvider>
        <CommandPalette />
      </CommandPaletteProvider>
    </DashboardContextStateContext.Provider>
  )
}
