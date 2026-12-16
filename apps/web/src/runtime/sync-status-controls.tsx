import { useCallback, useState } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { RefreshCwIcon } from 'lucide-react'

import { toast } from '@calibra-facil/ui/toast-facade'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  getDataSourceIndicatorModel,
  runDesktopManualSync,
} from '@/runtime/sync-status-model'
import {
  useSyncStatus,
  type SyncStatusContextValue,
} from '@/runtime/sync-status'

const OFFLINE_AREAS = [
  { to: '/dashboard/jobs', label: msg`Calibrações` },
  { to: '/dashboard/service-orders', label: msg`Ordens de serviço` },
  { to: '/dashboard/assets', label: msg`Instrumentos` },
  { to: '/dashboard/clients', label: msg`Clientes` },
] as const satisfies ReadonlyArray<{ to: string; label: MessageDescriptor }>

export function CloudOnlyOfflineState({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  const sync = useSyncStatus()
  const syncAction = useDesktopManualSyncAction(sync)
  const lastSynced = sync.lastSyncedAt
    ? formatSyncTimestamp(sync.lastSyncedAt)
    : ''

  return (
    <div className="rounded-lg border bg-card p-8">
      <div className="mx-auto flex max-w-xl flex-col items-center gap-3 text-center">
        <Badge variant="outline">{t`Disponível apenas online`}</Badge>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          <p className="text-sm text-muted-foreground">
            {description ??
              t`Esta área precisa da conexão com a nuvem. Conecte-se à internet para usá-la. Sem conexão, o desktop permite executar calibrações atribuídas, abrir ordens de serviço e cadastrar instrumentos, além de consultar clientes, instrumentos, padrões e métodos.`}
          </p>
        </div>
        {sync.lastSyncedAt ? (
          <p className="text-xs text-muted-foreground">
            {t`Última sincronização local: ${lastSynced}`}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {t`O cache local ainda não foi baixado. Sincronize ao menos uma vez com conexão para usar o modo offline.`}
          </p>
        )}
        <nav
          aria-label={t`Disponível offline`}
          className="flex flex-wrap justify-center gap-2"
        >
          {OFFLINE_AREAS.map((area) => (
            <Link
              key={area.to}
              to={area.to}
              className="rounded-md border px-3 py-1 text-xs font-medium hover:bg-muted"
            >
              {i18n._(area.label)}
            </Link>
          ))}
        </nav>
        {syncAction.canSync ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={syncAction.disabled}
            onClick={syncAction.run}
          >
            <RefreshCwIcon
              className={cn('size-4', syncAction.disabled && 'animate-spin')}
            />
            {t`Tentar sincronizar`}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export function DesktopDataSourceIndicator() {
  const sync = useSyncStatus()

  if (!sync.isDesktop) return null

  const model = getDataSourceIndicatorModel(sync)
  const lastSynced = sync.lastSyncedAt
    ? formatSyncTimestamp(sync.lastSyncedAt)
    : ''

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Badge
            variant={model.variant}
            className={cn('gap-1.5 px-2.5', model.className)}
          >
            <span
              aria-hidden
              className={cn('size-1.5 rounded-full', model.dotClassName)}
            />
            {model.label}
          </Badge>
        }
      />
      <TooltipContent side="bottom" align="end">
        <div className="max-w-72 space-y-1 text-sm">
          <p className="font-medium">{model.title}</p>
          <p className="text-muted-foreground">{model.description}</p>
          {sync.lastSyncedAt ? (
            <p className="text-muted-foreground">
              {t`Última sincronização: ${lastSynced}`}
            </p>
          ) : null}
        </div>
      </TooltipContent>
    </Tooltip>
  )
}

export function DesktopSyncButton() {
  const sync = useSyncStatus()
  const syncAction = useDesktopManualSyncAction(sync)

  if (!syncAction.canSync) {
    return null
  }

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label={t`Sincronizar cache local`}
            disabled={syncAction.disabled}
            onClick={syncAction.run}
          >
            <RefreshCwIcon
              className={cn('size-4', syncAction.disabled && 'animate-spin')}
            />
          </Button>
        }
      />
      <TooltipContent side="bottom" align="end">
        {t`Sincronizar cache local`}
      </TooltipContent>
    </Tooltip>
  )
}

export function useDesktopManualSyncAction(sync: SyncStatusContextValue) {
  const [isSyncing, setIsSyncing] = useState(false)
  const canSync =
    sync.isDesktop &&
    typeof window !== 'undefined' &&
    Boolean(window.calibraBridge)
  const disabled = isSyncing || sync.state === 'syncing'

  const run = useCallback(async () => {
    if (!window.calibraBridge) return

    setIsSyncing(true)
    try {
      await runDesktopManualSync(window.calibraBridge, sync.refresh)
      toast.success(t`Cache local sincronizado.`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao sincronizar cache local.`,
      )
    } finally {
      setIsSyncing(false)
    }
  }, [sync.refresh])

  return {
    canSync,
    disabled,
    run,
  }
}

function formatSyncTimestamp(value: string) {
  return formatInstant(value, 'date-time', { empty: value })
}
