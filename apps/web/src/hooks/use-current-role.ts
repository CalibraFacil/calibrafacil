import { roleNameFromUnknown, type RoleName } from '@calibra-facil/auth/access'
import {
  checkRolePermission,
  useActiveOrganization,
  useSession,
} from '@calibra-facil/auth/client'

type MembersSource = {
  members?: Array<{ userId?: string | null; role?: string | null }> | null
}

export function currentMemberRole(
  organization: MembersSource | null | undefined,
  userId: string | null | undefined,
): RoleName {
  const member = userId
    ? organization?.members?.find((entry) => entry.userId === userId)
    : undefined
  return roleNameFromUnknown(member?.role)
}

export function useCurrentRole(): RoleName {
  const { data: activeOrg } = useActiveOrganization()
  const { data: session } = useSession()
  return currentMemberRole(activeOrg, session?.user.id)
}

export function isLabManagerRole(role: string | null | undefined): boolean {
  return checkRolePermission(roleNameFromUnknown(role), {
    settings: ['update'],
  })
}

export function useIsLabManager(): boolean {
  return isLabManagerRole(useCurrentRole())
}
