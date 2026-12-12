/**
 * Query keys of the intake feature. Entrada reads the request and
 * service-order lists through their own factories (so their invalidations
 * reach it); only the lane totals the views panel sums have keys here.
 */
export const intakeKeys = {
  all: ['intake'] as const,
  laneCount: (organizationId: string, lane: string, search: string) =>
    ['intake', organizationId, 'lane-count', lane, search] as const,
}
