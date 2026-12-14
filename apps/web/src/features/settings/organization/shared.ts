import type { useActiveOrganization } from '@calibra-facil/auth/client'

export type ActiveOrganization = NonNullable<
  ReturnType<typeof useActiveOrganization>['data']
> & {
  cnpj?: string | null
  accreditationNumber?: string | null
  accreditationBodyCode?: string | null
  accreditationBody?: string | null
  accreditationActive?: boolean | null
  permissionariaAuthorizationNumber?: string | null
  permissionariaAuthorizationState?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  neighbourhood?: string | null
  city?: string | null
  state?: string | null
  cep?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logo?: string | null
  technicalManagerName?: string | null
  technicalManagerTitle?: string | null
  timeZone?: string | null
}
