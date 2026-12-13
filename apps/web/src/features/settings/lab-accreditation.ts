import { useActiveOrganization } from '@calibra-facil/auth/client'
import { accreditationUsesSeal } from '@calibra-facil/shared'

/**
 * Whether the laboratory's accrediting body prints the seal artwork (Cgcre),
 * so a screen about work not yet issued may speak of "the seal"; with any other
 * body the certificate prints the accreditation as text, and the screen says
 * "the accreditation" (discussion #416). An issued certificate follows the
 * body frozen with it instead (`useIssuedAccreditationSeal`).
 */
export function useLabAccreditationUsesSeal(): boolean {
  const { data: activeOrg } = useActiveOrganization()
  const organization: { accreditationBodyCode?: string | null } =
    activeOrg ?? {}
  return accreditationUsesSeal(organization.accreditationBodyCode ?? null)
}
