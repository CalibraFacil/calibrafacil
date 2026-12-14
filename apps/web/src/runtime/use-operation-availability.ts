import { useMemo } from 'react'
import {
  evaluateOperationAvailability,
  evaluateOperationsAvailability,
  type CalibraApiMethod,
  type CalibraApiNamespace,
  type OperationAvailability,
  type OperationRef,
  type OperationTargetState,
  type RuntimeHealthSnapshot,
} from '@calibra-facil/client-runtime'

import { isDesktopRuntime } from '@/runtime/desktop'
import {
  useBrowserOnlineStatus,
  useOptionalSyncStatus,
} from '@/runtime/sync-status'
import { buildRuntimeHealthSnapshot } from '@/runtime/runtime-health'

export function useRuntimeHealth(): RuntimeHealthSnapshot {
  const sync = useOptionalSyncStatus()
  const isDesktop = sync?.isDesktop ?? isDesktopRuntime()
  const browserOnline = useBrowserOnlineStatus(isDesktop)
  const hasBridge =
    typeof window !== 'undefined' && Boolean(window.calibraBridge)
  const state = sync?.state ?? 'idle'
  const lastSyncedAt = sync?.lastSyncedAt ?? null
  const lastError = sync?.lastError ?? null
  const scheduler = sync?.scheduler ?? null
  const pendingOutboxCount = sync?.pendingOutboxCount ?? 0
  const conflictCount = sync?.conflictCount ?? 0

  return useMemo(
    () =>
      buildRuntimeHealthSnapshot({
        isDesktop,
        browserOnline,
        hasBridge,
        sync: {
          state,
          lastSyncedAt,
          lastError,
          scheduler,
          pendingOutboxCount,
          conflictCount,
        },
      }),
    [
      browserOnline,
      conflictCount,
      hasBridge,
      isDesktop,
      lastError,
      lastSyncedAt,
      pendingOutboxCount,
      scheduler,
      state,
    ],
  )
}

export function useOperationAvailability<
  TNamespace extends CalibraApiNamespace,
>(
  namespace: TNamespace,
  method: CalibraApiMethod<TNamespace>,
  target?: OperationTargetState,
): OperationAvailability {
  const health = useRuntimeHealth()
  const targetSynced = target?.synced
  const targetPending = target?.hasPendingLocalChanges

  return useMemo(
    () =>
      evaluateOperationAvailability({
        namespace,
        method,
        health,
        target:
          targetSynced === undefined && targetPending === undefined
            ? undefined
            : { synced: targetSynced, hasPendingLocalChanges: targetPending },
      }),
    [health, method, namespace, targetPending, targetSynced],
  )
}

export function useAvailability(
  operations: readonly [OperationRef, ...OperationRef[]],
  target?: OperationTargetState,
): boolean {
  const health = useRuntimeHealth()
  const targetSynced = target?.synced
  const targetPending = target?.hasPendingLocalChanges

  return useMemo(
    () =>
      evaluateOperationsAvailability({
        operations,
        health,
        target:
          targetSynced === undefined && targetPending === undefined
            ? undefined
            : { synced: targetSynced, hasPendingLocalChanges: targetPending },
      }).available,
    [health, operations, targetPending, targetSynced],
  )
}
