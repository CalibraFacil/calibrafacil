import { useContext } from 'react'
import {
  QueryClient,
  QueryClientContext,
  queryOptions,
  useQuery,
} from '@tanstack/react-query'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import {
  COUNTRY_MODULES,
  isModuleAvailableInCountry,
  isModuleEnabledForLab,
  normalizeCountryCode,
  type CountryModule,
} from '@calibra-facil/shared/country'
import { isRecord } from '@calibra-facil/shared/record'

import { sessionKeys } from '@/lib/query-keys'
import { isDesktopRuntime } from '@/runtime/desktop'
import { calibraApi } from '@/utils/api'

export type OrganizationCountryFields = {
  country: string | null
  countryConfirmed: boolean
  enabledModules: CountryModule[] | null
}

function isCountryModule(value: unknown): value is CountryModule {
  return COUNTRY_MODULES.some((module) => module === value)
}

export function readOrganizationCountry(
  organization: unknown,
): OrganizationCountryFields {
  if (!isRecord(organization)) {
    return { country: null, countryConfirmed: true, enabledModules: null }
  }
  const country =
    typeof organization.country === 'string'
      ? normalizeCountryCode(organization.country)
      : null
  const enabledModules = Array.isArray(organization.enabledModules)
    ? organization.enabledModules.filter(isCountryModule)
    : null
  return {
    country,
    countryConfirmed: organization.countryConfirmed !== false,
    enabledModules,
  }
}

export function labUsesAllModules(country: string | null): boolean {
  return country === null || country === 'BR'
}

export function hiddenCountryModules(
  country: string | null,
  enabledModules: readonly CountryModule[] | null,
): CountryModule[] {
  return COUNTRY_MODULES.filter(
    (module) =>
      !isModuleEnabledForLab(
        { country, enabledModules: enabledModules ?? [] },
        module,
      ),
  )
}

function organizationProfileQueryOptions(
  organizationId: string | undefined,
  enabled: boolean,
) {
  return queryOptions({
    queryKey: sessionKeys.organizationProfile(organizationId),
    enabled: enabled && Boolean(organizationId) && !isDesktopRuntime(),
    queryFn: () => calibraApi.organizationProfile.get(),
    staleTime: 5 * 60_000,
  })
}

export function useOrganizationProfileQuery({
  enabled = true,
}: { enabled?: boolean } = {}) {
  const { data: activeOrg } = useActiveOrganization()
  return useQuery(organizationProfileQueryOptions(activeOrg?.id, enabled))
}

let detachedQueryClient: QueryClient | null = null

function detachedClient(): QueryClient {
  detachedQueryClient ??= new QueryClient()
  return detachedQueryClient
}

export type LabCountry = OrganizationCountryFields & {
  hiddenModules: CountryModule[]
  isModuleEnabled: (module: CountryModule) => boolean
  isModuleAvailable: (module: CountryModule) => boolean
}

export function useLabCountry(): LabCountry {
  const { data: activeOrg } = useActiveOrganization()
  const fields = readOrganizationCountry(activeOrg)
  const needsProfile =
    !labUsesAllModules(fields.country) && fields.enabledModules === null
  const contextClient = useContext(QueryClientContext)
  const profileQuery = useQuery(
    organizationProfileQueryOptions(
      activeOrg?.id,
      needsProfile && contextClient !== undefined,
    ),
    contextClient ?? detachedClient(),
  )
  const enabledModules =
    fields.enabledModules ??
    (profileQuery.data?.enabledModules
      ? [...profileQuery.data.enabledModules]
      : null)
  const hiddenModules = hiddenCountryModules(fields.country, enabledModules)
  return {
    ...fields,
    enabledModules,
    hiddenModules,
    isModuleEnabled: (module) => !hiddenModules.includes(module),
    isModuleAvailable: (module) =>
      isModuleAvailableInCountry(module, fields.country),
  }
}

export function useCountryModuleEnabled(module: CountryModule): boolean {
  return useLabCountry().isModuleEnabled(module)
}
