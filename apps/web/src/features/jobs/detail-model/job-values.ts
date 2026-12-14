import { parseNumericValue } from '@calibra-facil/shared/units'

export function jobCloudCommandTarget(job: unknown): {
  synced: boolean
  hasPendingLocalChanges: boolean
} {
  const syncState = readJobSyncState(job)

  return {
    synced: true,
    hasPendingLocalChanges: syncState !== null && syncState !== 'synced',
  }
}

function readJobSyncState(job: unknown): string | null {
  if (!job || typeof job !== 'object' || Array.isArray(job)) return null

  const value: unknown = Reflect.get(job, 'syncState')
  return typeof value === 'string' && value.length > 0 ? value : null
}

export function arrayValueAt(value: unknown, index: number): unknown {
  return Array.isArray(value) ? value[index] : undefined
}

export function numericValues(value: unknown): number[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => numericValues(item))
  }

  const parsed = parseNumericValue(value)
  return parsed == null ? [] : [parsed]
}
