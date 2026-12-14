import type {
  LocalDatabasePartition,
  LocalPartitionActivationResult,
} from '@calibra-facil/contracts'

export type LocalPartitionBridge = {
  activateLocalPartition(request: {
    partition: LocalDatabasePartition | null
    identityVerified: boolean
  }): Promise<LocalPartitionActivationResult>
}

export type PartitionIdentity = {
  userId: string | null | undefined
  organizationId: string | null | undefined
}

export function toLocalDatabasePartition(
  identity: PartitionIdentity | null | undefined,
): LocalDatabasePartition | null {
  if (!identity?.userId || !identity.organizationId) return null

  return {
    userId: identity.userId,
    organizationId: identity.organizationId,
  }
}

export type ActivateLocalPartitionOutcome = LocalPartitionActivationResult & {
  requiresCacheReset: boolean
}

export async function activateLocalPartition({
  bridge,
  identity,
  identityVerified,
}: {
  bridge: LocalPartitionBridge
  identity: PartitionIdentity | null | undefined
  identityVerified: boolean
}): Promise<ActivateLocalPartitionOutcome> {
  const result = await bridge.activateLocalPartition({
    partition: toLocalDatabasePartition(identity),
    identityVerified,
  })

  return {
    ...result,
    requiresCacheReset:
      result.status === 'refused' ||
      result.status === 'failed' ||
      (result.status === 'active' && result.switched),
  }
}
