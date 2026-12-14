import { jobKeys } from '@/features/jobs/keys'

export const reviewKeys = {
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
