import { lazy, Suspense } from 'react'
import {
  HeadContent,
  Outlet,
  createRootRouteWithContext,
  useLocation,
} from '@tanstack/react-router'
import { NuqsAdapter } from 'nuqs/adapters/tanstack-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { MotionConfig } from 'motion/react'

import type { QueryClient } from '@tanstack/react-query'

import { THEME_STORAGE_KEY } from '@calibra-facil/shared/client-storage-keys'
import { ThemeProvider } from '@/components/theme-provider'
import { usePrefersDark } from '@/hooks/use-prefers-dark'
import { OfflineBanner, SyncStatusProvider } from '@/runtime/sync-status'
import { DesktopLifecycleProvider } from '@/runtime/desktop-lifecycle'
import { pageTitle } from '@/app/router/page-title'

const ThemedToaster = lazy(() =>
  import('@/components/themed-toaster').then((module) => ({
    default: module.ThemedToaster,
  })),
)

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
  runtime: {
    isDesktop: boolean
  }
}>()({
  head: () => ({ meta: [{ title: pageTitle() }] }),
  component: RootComponent,
})

function RootComponent() {
  const { queryClient, runtime } = Route.useRouteContext()
  const isLanding = useLocation({ select: (l) => l.pathname === '/' })
  const prefersDark = usePrefersDark()
  const landingTheme = prefersDark ? 'dark' : 'light'

  return (
    <QueryClientProvider client={queryClient}>
      <HeadContent />
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
        storageKey={THEME_STORAGE_KEY}
        forcedTheme={isLanding ? landingTheme : undefined}
      >
        <MotionConfig reducedMotion="user">
          <DesktopLifecycleProvider isDesktop={runtime.isDesktop}>
            <SyncStatusProvider isDesktop={runtime.isDesktop}>
              <OfflineBanner />
              <NuqsAdapter>
                <Outlet />
              </NuqsAdapter>
            </SyncStatusProvider>
          </DesktopLifecycleProvider>
          <Suspense fallback={null}>
            <ThemedToaster position="bottom-right" />
          </Suspense>
        </MotionConfig>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
