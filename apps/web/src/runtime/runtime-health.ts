import type { SyncStatusSnapshot } from '@calibra-facil/contracts'
import type {
  CloudReachability,
  LocalRuntimeHealth,
  RuntimeHealthSnapshot,
} from '@calibra-facil/client-runtime'

export type RuntimeHealthInputs = {
  isDesktop: boolean
  browserOnline: boolean
  sync: Pick<SyncStatusSnapshot, 'state' | 'lastSyncedAt'> &
    Partial<
      Pick<
        SyncStatusSnapshot,
        'lastError' | 'scheduler' | 'pendingOutboxCount' | 'conflictCount'
      >
    >
  hasBridge: boolean
  localStatusUnreadable?: boolean
}

const TRANSPORT_FAILURE =
  /fetch|network|timeout|dns|socket|econn|enotfound|tls|certificate|HTTP 5\d\d/i

export function isTransportFailureMessage(message: string | null | undefined) {
  if (!message) return false

  return TRANSPORT_FAILURE.test(message)
}

export function classifyCloudReachability(
  inputs: RuntimeHealthInputs,
): CloudReachability {
  if (!inputs.isDesktop) return 'unknown'

  if (!inputs.browserOnline) return 'unreachable'

  const scheduler = inputs.sync.scheduler
  if (
    scheduler &&
    scheduler.consecutiveFailures > 0 &&
    isTransportFailureMessage(inputs.sync.lastError)
  ) {
    return 'unreachable'
  }

  if (
    inputs.sync.state === 'error' &&
    isTransportFailureMessage(inputs.sync.lastError)
  ) {
    return 'unreachable'
  }

  if (inputs.sync.state === 'syncing' || inputs.sync.lastSyncedAt !== null) {
    return 'reachable'
  }

  return 'unknown'
}

export function classifyLocalRuntimeHealth(
  inputs: RuntimeHealthInputs,
): LocalRuntimeHealth {
  if (!inputs.isDesktop) return 'unavailable'
  if (!inputs.hasBridge) return 'unavailable'
  if (inputs.localStatusUnreadable) return 'unavailable'

  return 'healthy'
}

export function buildRuntimeHealthSnapshot(
  inputs: RuntimeHealthInputs,
): RuntimeHealthSnapshot {
  const status = inputs.sync

  return {
    isDesktop: inputs.isDesktop,
    cloud: classifyCloudReachability(inputs),
    localRuntime: classifyLocalRuntimeHealth(inputs),
    localCacheBootstrapped: inputs.isDesktop && status.lastSyncedAt !== null,
    pendingOutboxCount: status.pendingOutboxCount ?? 0,
    conflictCount: status.conflictCount ?? 0,
  }
}
