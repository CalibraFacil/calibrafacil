import type { useActiveOrganization } from '@calibra-facil/auth/client'

export type ActiveOrganization = NonNullable<
  ReturnType<typeof useActiveOrganization>['data']
> & {
  street?: string | null
  number?: string | null
  complement?: string | null
  city?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  logo?: string | null
  technicalManagerName?: string | null
  technicalManagerTitle?: string | null
  timeZone?: string | null
}
