import { useQuery } from '@tanstack/react-query'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import { calibraApi } from '@/utils/api'
import { sessionKeys } from '@/lib/query-keys'

/** The laboratory's currency setting, as the settings page reads and writes it. */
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

/**
 * The currency a NEW money record (a service, a material, an agreement) is
 * created in, and the one the dashboards' totals are shown in: the
 * laboratory's setting (Settings → Organização). BRL while it loads or where
 * it cannot be read (the desktop offline). An existing record is always shown
 * in its own currency, never this one.
 */
export function useLabCurrency(): string {
  const { data } = useLabCurrencyQuery()
  return data?.currency ?? DEFAULT_LAB_CURRENCY
}
