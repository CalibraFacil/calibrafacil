import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { useQuery } from '@tanstack/react-query'
import { RefreshCwIcon } from 'lucide-react'
import {
  type SyncState,
  type SyncStatusSnapshot,
} from '@calibra-facil/contracts'
import { toast } from '@calibra-facil/ui/toast-facade'

import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { syncKeys } from '@/features/sync/keys'
import { localPartitionKeys } from '@/runtime/local-partition-keys'
import { getDeadEventsBannerLabel } from '@/runtime/sync-dead-events'
import {
  getDataSourceIndicatorModel,
  isDesktopCloudOnlyUnavailableSnapshot,
  runDesktopManualSync,
  syncCompletionClearedBlockers,
  updateRequiredMessage,
} from '@/runtime/sync-status-model'
import { useQueryClient } from '@tanstack/react-query'
import { formatInstant } from '@calibra-facil/shared/format'

const initialSnapshot: SyncStatusSnapshot = {
  state: 'idle',
  pendingOutboxCount: 0,
  conflictCount: 0,
  lastSyncedAt: null,
}

let latestBridgeSnapshot: SyncStatusSnapshot | null = null

function subscribeToBridgeSyncStatus(onStoreChange: () => void) {
  if (typeof window === 'undefined' || !window.calibraBridge) {
    return () => {}
  }

  return window.calibraBridge.onSyncStatus((snapshot: SyncStatusSnapshot) => {
    latestBridgeSnapshot = snapshot
    onStoreChange()
  })
}

function subscribeToNothing() {
  return () => {}
}

function subscribeToBrowserOnlineStatus(onStoreChange: () => void) {
  if (typeof window === 'undefined') {
    return () => {}
  }

  window.addEventListener('online', onStoreChange)
  window.addEventListener('offline', onStoreChange)

  return () => {
    window.removeEventListener('online', onStoreChange)
    window.removeEventListener('offline', onStoreChange)
  }
}

function getBridgeSnapshot() {
  return latestBridgeSnapshot
}

function getBrowserOnlineSnapshot() {
  if (typeof navigator === 'undefined') return true

  return navigator.onLine
}

function getServerBrowserOnlineSnapshot() {
  return true
}

export function useBrowserOnlineStatus(isDesktop: boolean) {
  return useSyncExternalStore(
    isDesktop ? subscribeToBrowserOnlineStatus : subscribeToNothing,
    getBrowserOnlineSnapshot,
    getServerBrowserOnlineSnapshot,
  )
}

export type SyncStatusContextValue = SyncStatusSnapshot & {
  isDesktop: boolean
  refresh(): Promise<void>
}

const SyncStatusContext = createContext<SyncStatusContextValue | null>(null)

function useSyncWakeTriggers(isDesktop: boolean) {
  useMountEffect(() => {
    if (!isDesktop || typeof window === 'undefined') return

    const wake = () => {
      void window.calibraBridge?.wakeSync('reconnect').catch(() => undefined)
    }
    const wakeOnVisible = () => {
      if (document.visibilityState === 'visible') wake()
    }

    window.addEventListener('online', wake)
    document.addEventListener('visibilitychange', wakeOnVisible)

    return () => {
      window.removeEventListener('online', wake)
      document.removeEventListener('visibilitychange', wakeOnVisible)
    }
  })
}

function useRefetchOnSyncCompletion(isDesktop: boolean) {
  const queryClient = useQueryClient()

  useMountEffect(() => {
    if (!isDesktop || typeof window === 'undefined') return

    let previous: SyncStatusSnapshot | null = latestBridgeSnapshot

    return window.calibraBridge?.onSyncStatus((snapshot) => {
      const cleared = syncCompletionClearedBlockers(previous, snapshot)
      previous = snapshot
      if (!cleared) return

      void queryClient.invalidateQueries({
        predicate: (query) => {
          const root = query.queryKey[0]
          return root !== syncKeys.status[0] && root !== localPartitionKeys.root
        },
      })
    })
  })
}

export function SyncStatusProvider({
  children,
  isDesktop,
}: {
  children: ReactNode
  isDesktop: boolean
}) {
  useSyncWakeTriggers(isDesktop)
  useRefetchOnSyncCompletion(isDesktop)

  const bridgeSnapshot = useSyncExternalStore(
    isDesktop ? subscribeToBridgeSyncStatus : subscribeToNothing,
    getBridgeSnapshot,
    getBridgeSnapshot,
  )
  const { data, refetch } = useQuery({
    queryKey: syncKeys.status,
    enabled: isDesktop,
    refetchInterval: 15_000,
    queryFn: async (): Promise<SyncStatusSnapshot> => {
      if (!isDesktop || !window.calibraBridge) {
        return initialSnapshot
      }

      return window.calibraBridge.getSyncStatus()
    },
  })

  const snapshot = bridgeSnapshot ?? data ?? initialSnapshot
  const refresh = useCallback(async () => {
    await refetch()
  }, [refetch])

  const value = useMemo<SyncStatusContextValue>(
    () => ({
      ...snapshot,
      isDesktop,
      refresh,
    }),
    [isDesktop, refresh, snapshot],
  )

  return (
    <SyncStatusContext.Provider value={value}>
      {children}
    </SyncStatusContext.Provider>
  )
}

export function useSyncStatus() {
  const context = useContext(SyncStatusContext)
  if (!context) {
    throw new Error('useSyncStatus must be used within SyncStatusProvider')
  }

  return context
}

export function useOptionalSyncStatus() {
  return useContext(SyncStatusContext)
}

export function useDesktopCloudOnlyUnavailable() {
  const sync = useSyncStatus()
  const isBrowserOnline = useBrowserOnlineStatus(sync.isDesktop)

  return isDesktopCloudOnlyUnavailableSnapshot(sync, { isBrowserOnline })
}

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

export function OfflineBanner() {
  const sync = useSyncStatus()

  const needsAction = sync.state === 'conflict' || sync.state === 'error'
  const deadLabel = getDeadEventsBannerLabel(sync.deadOutboxCount)

  const updateRequired = sync.updateRequiredVersion
    ? updateRequiredMessage(sync.updateRequiredVersion)
    : null

  if (!sync.isDesktop || (!needsAction && !deadLabel && !updateRequired)) {
    return null
  }

  return (
    <div
      role="status"
      className={cn(
        'flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-b px-4 py-2 text-center text-sm font-medium',
        STATUS_TONE.warning.alert,
      )}
    >
      {updateRequired ? <span>{updateRequired}</span> : null}
      {needsAction && !updateRequired ? (
        <div className="flex items-center gap-3">
          <span>{getSyncStatusLabel(sync.state)}</span>
          {sync.state === 'conflict' ? (
            <Link
              to="/dashboard/sync/conflicts"
              className="underline underline-offset-4"
            >
              {t`Revisar conflitos`}
            </Link>
          ) : null}
        </div>
      ) : null}
      {deadLabel ? (
        <div className="flex items-center gap-3">
          <span>{deadLabel}</span>
          <Link
            to="/dashboard/sync/conflicts"
            className="underline underline-offset-4"
          >
            {t`Revisar`}
          </Link>
        </div>
      ) : null}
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

function getSyncStatusLabel(state: SyncState) {
  switch (state) {
    case 'offline':
      return t`Modo offline. Alterações locais serão sincronizadas quando a conexão voltar.`
    case 'error':
      return t`A sincronização precisa de atenção.`
    case 'conflict':
      return t`Há conflitos de sincronização pendentes.`
    case 'syncing':
      return t`Sincronizando alterações locais.`
    case 'idle':
      return t`Sincronização em dia.`
  }
}

function formatSyncTimestamp(value: string) {
  return formatInstant(value, 'date-time', { empty: value })
}
