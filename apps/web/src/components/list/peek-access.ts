import { checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck, RoleName } from '@calibra-facil/auth/access'

import { useCurrentRole } from '@/hooks/use-current-role'

export type PeekCan = (check: PermissionCheck) => boolean

export function roleCan(role: RoleName): PeekCan {
  return (check) => checkRolePermission(role, check)
}

export function usePeekCan(): PeekCan {
  return roleCan(useCurrentRole())
}

export type PeekStepModel = {
  sentence?: string
  actionLabel?: string
  blockedReason?: string
}

export function gatePeekStep(
  step: PeekStepModel,
  allowed: boolean,
  reason: string,
): PeekStepModel {
  if (!step.actionLabel || allowed) return step
  return {
    ...(step.sentence ? { sentence: step.sentence } : {}),
    blockedReason: reason,
  }
}
