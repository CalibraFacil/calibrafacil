import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
} from 'react'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { useQuery } from '@tanstack/react-query'
import {
  type SyncState,
  type SyncStatusSnapshot,
} from '@calibra-facil/contracts'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { syncKeys } from '@/features/sync/keys'
import { localPartitionKeys } from '@/runtime/local-partition-keys'
import { getDeadEventsBannerLabel } from '@/runtime/sync-dead-events'
import {
  isDesktopCloudOnlyUnavailableSnapshot,
  syncCompletionClearedBlockers,
  updateRequiredMessage,
} from '@/runtime/sync-status-model'
import { useQueryClient } from '@tanstack/react-query'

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
