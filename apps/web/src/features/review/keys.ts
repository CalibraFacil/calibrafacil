import { jobKeys } from '@/features/jobs/keys'

/**
 * Query keys of the decision queue. Its own reads live under the jobs key
 * scope, so a job's lifecycle event (`jobEventQueryKeys`) refreshes them too.
 */
export const reviewKeys = {
  /** An instrument's approved calibrations ("Última calibração"). */
  assetApproved: (
    organizationId: string,
    assetId: number | null,
    limit: number,
  ) =>
    [
      ...jobKeys.listScope(organizationId),
      'asset-approved',
      assetId,
      limit,
    ] as const,
}
