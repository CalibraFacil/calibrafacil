import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { ReactNode } from 'react'
import { checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck, RoleName } from '@calibra-facil/auth/access'

export function useHasPermission(permissions: PermissionCheck): boolean {
  const role = useCurrentRole()
  return checkRolePermission(role, permissions)
}

interface RoleGateProps {
  roles: Array<RoleName>
  children: ReactNode
  fallback?: ReactNode
}

export function RoleGate({ roles, children, fallback = null }: RoleGateProps) {
  const currentRole = useCurrentRole()

  if (!roles.includes(currentRole)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface ManagerGateProps {
  children: ReactNode
}

export function ShowForManager({ children }: ManagerGateProps) {
  return useIsLabManager() ? <>{children}</> : null
}

export function HideFromManager({ children }: ManagerGateProps) {
  return useIsLabManager() ? null : <>{children}</>
}
