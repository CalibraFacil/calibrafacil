import { checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck, RoleName } from '@calibra-facil/auth/access'

import { useCurrentRole } from '@/hooks/use-current-role'

/**
 * Whether the signed-in role holds a permission (the real RBAC table of
 * `@calibra-facil/auth`). A peek offers its next command only to a role that
 * can run it (spec §1.3: "the command that is legal now for this user"); any
 * other role reads the next step with the reason, and no button.
 */
export type PeekCan = (check: PermissionCheck) => boolean

export function roleCan(role: RoleName): PeekCan {
  return (check) => checkRolePermission(role, check)
}

export function usePeekCan(): PeekCan {
  return roleCan(useCurrentRole())
}

/**
 * A peek's next step without the link: the sentence, the label of the button
 * that opens the page where the command runs, and, when this role cannot run
 * it, why (shown in place of the button).
 */
export type PeekStepModel = {
  sentence?: string
  actionLabel?: string
  blockedReason?: string
}

/**
 * Keeps `step`'s button when `allowed`, otherwise drops it and says why. A
 * step with no button stays as it is.
 */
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
