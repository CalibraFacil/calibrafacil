import { t } from '@lingui/core/macro'
import { Link, useLocation, useRouter } from '@tanstack/react-router'
import { CompassIcon, TriangleAlertIcon, WifiOffIcon } from 'lucide-react'
import type { ErrorComponentProps } from '@tanstack/react-router'

import { EmptyState } from '@calibra-facil/ui/empty'
import { Spinner } from '@calibra-facil/ui/spinner'
import { reportClientError } from '@calibra-facil/shared/client-error'
import { isNetworkFailure } from '@calibra-facil/shared/network-failure'

import { useOptionalCommandPalette } from '@/features/command-palette/command-context'

const BOUNDARY_WRAPPER_CLASS =
  'flex min-h-[60vh] w-full items-center justify-center p-6'

function RouteErrorFallback({ error, reset }: ErrorComponentProps) {
  const router = useRouter()
  const offline = isNetworkFailure(error)

  return (
    <div className={BOUNDARY_WRAPPER_CLASS}>
      <EmptyState
        titleAs="h1"
        icon={offline ? WifiOffIcon : TriangleAlertIcon}
        title={
          offline
            ? t`Sem conexão com o servidor`
            : t`Algo deu errado ao carregar esta página`
        }
        description={
          offline
            ? t`A página não pôde ser carregada. Confira a conexão e tente de novo.`
            : t`O erro foi registrado. Tente novamente; se o problema continuar, volte ao início.`
        }
        primaryAction={{
          label: t`Tentar novamente`,
          onClick: () => {
            reset()
            void router.invalidate()
          },
        }}
        secondaryAction={{
          label: t`Ir para o início`,
          render: <Link to="/dashboard" />,
        }}
      />
    </div>
  )
}

export function RoutePendingFallback() {
  return (
    <div className={BOUNDARY_WRAPPER_CLASS} role="status" aria-live="polite">
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner aria-hidden role="presentation" className="size-5" />
        <span>{t`Carregando…`}</span>
      </div>
    </div>
  )
}

function RouteNotFoundFallback() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const palette = useOptionalCommandPalette()
  return (
    <div className={BOUNDARY_WRAPPER_CLASS}>
      <EmptyState
        titleAs="h1"
        icon={CompassIcon}
        title={t`Página não encontrada`}
        description={
          <>
            <code className="font-mono text-foreground text-xs break-all">
              {pathname}
            </code>
            <span className="mt-1 block">
              {t`O endereço pode ter mudado ou o conteúdo não existe mais.`}
            </span>
          </>
        }
        primaryAction={{
          label: t`Ir para o início`,
          render: <Link to="/dashboard" />,
        }}
        {...(palette
          ? {
              secondaryAction: {
                label: t`Buscar`,
                onClick: () => palette.setOpen(true),
                shortcut: { keys: ['k'], mod: true },
              },
            }
          : {})}
      />
    </div>
  )
}

export const routeBoundaryOptions = {
  defaultErrorComponent: RouteErrorFallback,
  defaultPendingComponent: RoutePendingFallback,
  defaultNotFoundComponent: RouteNotFoundFallback,
  defaultOnCatch: (error: Error, info: { componentStack?: string | null }) => {
    if (isNetworkFailure(error)) return
    reportClientError(error, {
      app: 'web',
      route: typeof window === 'undefined' ? '' : window.location.pathname,
      componentStack: info.componentStack,
    })
  },
}
