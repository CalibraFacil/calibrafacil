import { useActiveOrganization } from '@calibra-facil/auth/client'
import { accreditationUsesSeal } from '@calibra-facil/shared'

export function useLabAccreditationUsesSeal(): boolean {
  const { data: activeOrg } = useActiveOrganization()
  const organization: { accreditationBodyCode?: string | null } =
    activeOrg ?? {}
  return accreditationUsesSeal(organization.accreditationBodyCode ?? null)
}

export function useLabAccreditationBodyCode(): string | null {
  const { data: activeOrg } = useActiveOrganization()
  const organization: { accreditationBodyCode?: string | null } =
    activeOrg ?? {}
  return organization.accreditationBodyCode ?? null
}

export function useLabAccreditationActive(): boolean {
  const { data: activeOrg } = useActiveOrganization()
  const organization: { accreditationActive?: boolean | null } = activeOrg ?? {}
  return organization.accreditationActive === true
}
