import { useSession } from '@calibra-facil/auth/client'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import type { ExecutionDraftOwner } from '@/features/jobs/execution-draft'

export function resolveExecutionDraftOwner(
  organizationId: string | null | undefined,
  userId: string | null | undefined,
): ExecutionDraftOwner | null {
  if (!organizationId || !userId) return null
  return { organizationId, userId }
}

export function useExecutionDraftOwner(): ExecutionDraftOwner | null {
  const { activeOrganizationId } = useDashboardContextState()
  const { data: session } = useSession()

  return resolveExecutionDraftOwner(activeOrganizationId, session?.user.id)
}
