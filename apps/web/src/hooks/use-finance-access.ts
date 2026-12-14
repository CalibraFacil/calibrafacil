import { useQuery } from '@tanstack/react-query'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { calibraApi } from '@/utils/api'
import { operation } from '@calibra-facil/client-runtime'
import { isDesktopRuntime } from '@/runtime/desktop'
import { useAvailability } from '@/runtime/use-operation-availability'
import { sessionKeys } from '@/lib/query-keys'

const FINANCE_MODULE = [
  operation('access', 'getFinanceAccess'),
  operation('finance', 'getOverview'),
] as const

export function useFinanceModuleAvailable() {
  return useAvailability(FINANCE_MODULE)
}

export function useFinanceAccess() {
  const { data: activeOrg } = useActiveOrganization()
  const isDesktop = isDesktopRuntime()

  return useQuery({
    queryKey: sessionKeys.financeAccess(activeOrg?.id ?? 'no-org'),
    enabled: isDesktop || Boolean(activeOrg?.id),
    queryFn: async () => calibraApi.access.getFinanceAccess(),
  })
}
