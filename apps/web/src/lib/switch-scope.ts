import type { QueryClient } from '@tanstack/react-query'
import { organization } from '@calibra-facil/auth/client'

import { DASHBOARD_ORG_KEY } from '@calibra-facil/shared/client-storage-keys'

import { DASHBOARD_UNIT_KEY_PREFIX } from '@/app/config/runtime'
import { setStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'

export async function switchScope<T>(
  queryClient: QueryClient,
  apply: () => Promise<T> | T,
  switched: (result: T) => boolean = () => true,
): Promise<T> {
  await queryClient.cancelQueries()
  const result = await apply()
  if (switched(result)) await queryClient.resetQueries()
  return result
}

export function switchActiveOrganization(
  queryClient: QueryClient,
  organizationId: string,
) {
  return switchScope(
    queryClient,
    async () => {
      const result = await organization.setActive({ organizationId })
      if (!result.error) setStoredDashboardOrganizationId(organizationId)
      return result
    },
    (result) => !result.error,
  )
}

export function watchOtherTabScope(
  queryClient: QueryClient,
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const onStorage = (event: Event) => {
    if (!(event instanceof StorageEvent)) return
    const { key, newValue } = event
    if (!key || !newValue) return
    if (key === DASHBOARD_ORG_KEY) {
      void switchScope(queryClient, async () => {
        try {
          await organization.setActive({ organizationId: newValue })
        } catch {}
      })
    } else if (key.startsWith(DASHBOARD_UNIT_KEY_PREFIX)) {
      void switchScope(queryClient, () => undefined)
    }
  }
  target.addEventListener('storage', onStorage)
  return () => target.removeEventListener('storage', onStorage)
}
