import { t } from '@lingui/core/macro'
import type { QueryClient, QueryKey } from '@tanstack/react-query'
import type { SyncReconcileResult } from '@calibra-facil/client-runtime'

import { calibraApi } from '@/utils/api'

export async function reconcileAfterCloudCommand(
  queryClient: QueryClient,
  queryKeys: readonly QueryKey[],
): Promise<SyncReconcileResult> {
  const result = await calibraApi.sync.reconcile()

  await Promise.all(
    queryKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  )

  return result
}

export function describeReconcileLag(result: SyncReconcileResult) {
  if (result.reconciled) return null
  if (result.reason === 'browser-has-no-local-cache') return null

  return t`A ação foi registrada na nuvem. Os dados locais deste computador serão atualizados na próxima sincronização.`
}
