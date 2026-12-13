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

/**
 * `navigator.onLine` as a subscribed store, and *only* on desktop: in the
 * browser the value would be a claim about the same connection that serves
 * every request, so acting on it adds a false negative without adding a
 * fallback.
 */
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

/**
 * Tell the local server to sync when the world outside it changes.
 *
 * The renderer sees two signals the main process cannot: the OS reporting the
 * network back, and the operator returning to the window. Both are advisory —
 * the scheduler coalesces and debounces, so a flapping connection or a user
 * alt-tabbing produces one sync, not a storm.
 */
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

/**
 * Refetch cached entity data once a sync has changed it underneath.
 *
 * A cloud command's availability is derived from the entity's local
 * `syncState`, which sync rewrites in SQLite without React Query hearing about
 * it. Without this, a job whose execution has just been pushed keeps reporting
 * "pending local changes" and stays unapprovable after the sync it was waiting
 * for succeeded.
 *
 * Everything is invalidated except the sync surfaces themselves — narrowing to
 * a list of entity keys would silently miss whichever one is added next, and
 * the cost here is a refetch of what is on screen.
 */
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

/**
 * The sync snapshot when there is one, `null` otherwise.
 *
 * Availability gating is used far outside the dashboard shell — public routes,
 * isolated component tests, anything rendered before the provider mounts — and
 * in those trees "no provider" is a fact, not a bug. Throwing there would turn
 * a missing wrapper into a blank screen on a page that has no sync surface to
 * report in the first place.
 */
export function useOptionalSyncStatus() {
  return useContext(SyncStatusContext)
}

export function useDesktopCloudOnlyUnavailable() {
  const sync = useSyncStatus()
  const isBrowserOnline = useBrowserOnlineStatus(sync.isDesktop)

  return isDesktopCloudOnlyUnavailableSnapshot(sync, { isBrowserOnline })
}

/**
 * What the desktop can do without a connection. The routes
 * are the entries of `desktopOfflineRoutes`; this is the short list shown to a
 * user who landed on an online-only screen.
 */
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

  const showState = sync.state !== 'idle' && sync.state !== 'syncing'
  // Refused events are not pending and do not move the sync state: an idle,
  // fully synced desktop can still be sitting on work the cloud will never take.
  const deadLabel = getDeadEventsBannerLabel(sync.deadOutboxCount)

  const updateRequired = sync.updateRequiredVersion
    ? updateRequiredMessage(sync.updateRequiredVersion)
    : null

  if (!sync.isDesktop || (!showState && !deadLabel && !updateRequired)) {
    return null
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm font-medium text-amber-900">
      {updateRequired ? <span>{updateRequired}</span> : null}
      {showState && !updateRequired ? (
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

/**
 * The "sincronizar agora" affordance, shared by the status chip and by every
 * action that a sync could unblock — so pressing it from a blocked button does
 * exactly what pressing it in the header does.
 */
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
