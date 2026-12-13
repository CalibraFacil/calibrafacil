import { queryOptions } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'

/** Query keys and options of the NFS-e settings. */
export const nfseSettingsKeys = {
  all: ['nfse'] as const,
  settings: (unitId: string | number | null | undefined) =>
    ['nfse', 'settings', unitId ?? 'no-unit'] as const,
  serviceCodes: (unitId: string | number | null | undefined) =>
    ['nfse', 'service-codes', unitId ?? 'no-unit'] as const,
}

export function nfseSettingsQueryOptions(unitId: number | null) {
  return queryOptions({
    queryKey: nfseSettingsKeys.settings(unitId),
    queryFn: () => calibraApi.nfse.getSettings(),
  })
}

export function serviceFiscalCodesQueryOptions(unitId: number | null) {
  return queryOptions({
    queryKey: nfseSettingsKeys.serviceCodes(unitId),
    queryFn: () => calibraApi.nfse.listServiceCodes(),
  })
}
