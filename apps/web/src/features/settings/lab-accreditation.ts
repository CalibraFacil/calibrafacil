import { useQuery } from '@tanstack/react-query'
import { useActiveOrganization } from '@calibra-facil/auth/client'
import type { LaboratoryAccreditation } from '@calibra-facil/contracts'
import { accreditationUsesSeal } from '@calibra-facil/shared'

import { calibraApi } from '@/utils/api'

export function labAccreditationsQueryKey(organizationId: string) {
  return ['organization-accreditations', organizationId] as const
}

function primaryLabAccreditation(
  accreditations: readonly LaboratoryAccreditation[],
): LaboratoryAccreditation | null {
  return (
    accreditations.find((accreditation) => accreditation.active) ??
    accreditations[0] ??
    null
  )
}

export function useLabPrimaryAccreditation(): LaboratoryAccreditation | null {
  const { data: activeOrg } = useActiveOrganization()
  const organizationId = activeOrg?.id ?? ''
  const { data } = useQuery({
    queryKey: labAccreditationsQueryKey(organizationId),
    enabled: organizationId !== '',
    queryFn: () => calibraApi.accreditations.list(),
    retry: false,
  })
  return primaryLabAccreditation(data?.accreditations ?? [])
}

export function useLabAccreditationUsesSeal(): boolean {
  return accreditationUsesSeal(useLabPrimaryAccreditation()?.bodyCode ?? null)
}

export function useLabAccreditationBodyCode(): string | null {
  return useLabPrimaryAccreditation()?.bodyCode ?? null
}

export function useLabAccreditationActive(): boolean {
  return useLabPrimaryAccreditation()?.active === true
}
