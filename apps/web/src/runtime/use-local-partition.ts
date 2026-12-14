import { t } from '@lingui/core/macro'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { labAuthClient } from '@calibra-facil/auth/client'

import { isDesktopRuntime } from '@/runtime/desktop'
import {
  verificationAuthorizes,
  verifyCloudIdentity,
} from '@/runtime/desktop-identity'
import {
  activateLocalPartition,
  type ActivateLocalPartitionOutcome,
} from '@/runtime/local-partition'
import { localPartitionKeys } from '@/runtime/local-partition-keys'

export function useLocalPartition({
  userId,
  organizationId,
}: {
  userId: string | null | undefined
  organizationId: string | null | undefined
}) {
  const queryClient = useQueryClient()
  const isDesktop = isDesktopRuntime()

  return useQuery({
    queryKey: localPartitionKeys.activation(userId, organizationId),
    enabled: isDesktop && Boolean(userId) && Boolean(organizationId),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
    queryFn: async (): Promise<ActivateLocalPartitionOutcome> => {
      const bridge = window.calibraBridge
      if (!bridge) {
        return { status: 'idle', requiresCacheReset: false }
      }

      const identity = await verifyCloudIdentity(() =>
        labAuthClient.getSession({ query: { disableCookieCache: true } }),
      )

      const authorized =
        userId !== undefined &&
        userId !== null &&
        organizationId !== undefined &&
        organizationId !== null &&
        verificationAuthorizes(identity, { userId, organizationId })

      const outcome = await activateLocalPartition({
        bridge,
        identity: { userId, organizationId },
        identityVerified: authorized,
      })

      if (outcome.requiresCacheReset) {
        queryClient.removeQueries({
          predicate: (query) => query.queryKey[0] !== localPartitionKeys.root,
        })
      }

      return outcome
    },
  })
}

export type LocalPartitionGate =
  | { state: 'ready' }
  | { state: 'pending' }
  | { state: 'blocked'; message: string }

export function resolveLocalPartitionGate({
  isDesktop,
  isPending,
  outcome,
  error,
}: {
  isDesktop: boolean
  isPending: boolean
  outcome: ActivateLocalPartitionOutcome | undefined
  error: unknown
}): LocalPartitionGate {
  if (!isDesktop) return { state: 'ready' }

  if (error) {
    return {
      state: 'blocked',
      message: t`Não foi possível preparar os dados locais desta conta neste computador.`,
    }
  }

  if (isPending || !outcome) return { state: 'pending' }

  if (outcome.status === 'refused' || outcome.status === 'failed') {
    return { state: 'blocked', message: outcome.message }
  }

  return { state: 'ready' }
}
