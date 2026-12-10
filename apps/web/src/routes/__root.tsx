import { lazy, Suspense } from 'react'
import {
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

// The toast stack (Base UI Toast + floating-ui) is not needed for the first
// paint. `toast()` comes from `@calibra-facil/ui/toast-facade`, which queues
// calls until this chunk has loaded and registered itself.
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
  component: RootComponent,
})

function RootComponent() {
  const { queryClient, runtime } = Route.useRouteContext()
  // Landing follows the OS color scheme rather than the visitor's saved
  // dashboard theme. forcedTheme overrides the rendered class without
  // touching storage, so the dashboard's Appearance choice is preserved.
  const isLanding = useLocation({ select: (l) => l.pathname === '/' })
  const prefersDark = usePrefersDark()
  const landingTheme = prefersDark ? 'dark' : 'light'

  return (
    <QueryClientProvider client={queryClient}>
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
            <ThemedToaster position="top-center" />
          </Suspense>
        </MotionConfig>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
