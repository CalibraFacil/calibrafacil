import { t } from '@lingui/core/macro'
import {
  createBrowserHistory,
  createHashHistory,
  createRouter,
} from '@tanstack/react-router'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

import { navCountKeys } from '@/app/shell/nav-count-keys'
import { toast } from '@calibra-facil/ui/toast-facade'
import { routeTree } from './routeTree.gen'
import { isDesktopRuntime } from './runtime/desktop'
import { routeBoundaryOptions } from './app/router/route-boundaries'
import {
  createSessionExpiryHandler,
  sessionExpiredDescription,
  shouldRetryQuery,
} from './app/session-expiry'
import { markDesktopSignedOut } from './runtime/desktop-auth'
import { refreshAfterRejectedMutation } from './app/mutation-errors'

const SESSION_EXPIRED_TOAST_ID = 'session-expired'

export const getRouter = () => {
  const isDesktop = isDesktopRuntime()
  let goToSignIn: (redirect: string) => void = () => {}
  let currentLocation: () => string = () => '/dashboard'
  const onSessionExpired = createSessionExpiryHandler({
    currentLocation: () => currentLocation(),
    notify: ({ onSignIn, onDismiss }) => {
      toast.error(t`Sessão expirada`, {
        id: SESSION_EXPIRED_TOAST_ID,
        description: sessionExpiredDescription(isDesktop),
        duration: Infinity,
        action: { label: t`Entrar novamente`, onClick: onSignIn },
        onDismiss,
      })
    },
    prepareSignIn: isDesktop ? markDesktopSignedOut : undefined,
    goToSignIn: (redirect) => goToSignIn(redirect),
  })
  const onMutationRejected = refreshAfterRejectedMutation(() => queryClient)
  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: onSessionExpired }),
    mutationCache: new MutationCache({
      onError: (error) => {
        onSessionExpired(error)
        onMutationRejected(error)
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: navCountKeys.all })
      },
    }),
    defaultOptions: {
      queries: {
        staleTime: 60 * 5000,
        retry: shouldRetryQuery,
      },
    },
  })

  const router = createRouter({
    routeTree,
    history: isDesktop ? createHashHistory() : createBrowserHistory(),
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadDelay: 80,
    defaultPreloadStaleTime: 0,
    ...routeBoundaryOptions,
    context: {
      queryClient,
      runtime: {
        isDesktop,
      },
    },
  })

  currentLocation = () =>
    `${router.state.location.pathname}${router.state.location.searchStr}`
  goToSignIn = (redirect) => {
    void router.navigate({ to: '/sign-in', search: { redirect } })
  }

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
