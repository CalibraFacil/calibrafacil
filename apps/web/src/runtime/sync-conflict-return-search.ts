export type SyncConflictReturnSearch = {
  syncConflictId?: string
  returnTo?: '/dashboard/sync/conflicts'
}

export function parseSyncConflictReturnSearch(
  search: Record<string, unknown>,
): SyncConflictReturnSearch {
  return {
    syncConflictId:
      typeof search.syncConflictId === 'string'
        ? search.syncConflictId
        : undefined,
    returnTo:
      search.returnTo === '/dashboard/sync/conflicts'
        ? '/dashboard/sync/conflicts'
        : undefined,
  }
}

export function getSyncConflictReturnSearch(conflictId: string) {
  return {
    syncConflictId: conflictId,
    returnTo: '/dashboard/sync/conflicts',
  } satisfies SyncConflictReturnSearch
}

export function shouldReturnToSyncConflicts(search: SyncConflictReturnSearch) {
  return Boolean(search.syncConflictId && search.returnTo)
}
