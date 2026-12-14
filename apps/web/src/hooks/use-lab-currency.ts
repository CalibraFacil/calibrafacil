import { useQuery } from '@tanstack/react-query'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import { calibraApi } from '@/utils/api'
import { sessionKeys } from '@/lib/query-keys'

export function useLabCurrencyQuery() {
  const { data: activeOrg } = useActiveOrganization()
  return useQuery({
    queryKey: sessionKeys.labCurrency(activeOrg?.id),
    enabled: Boolean(activeOrg?.id),
    queryFn: async () => calibraApi.finance.getLabCurrency(),
    staleTime: 5 * 60_000,
    retry: false,
  })
}

export function useLabCurrency(): string {
  const { data } = useLabCurrencyQuery()
  return data?.currency ?? DEFAULT_LAB_CURRENCY
}
