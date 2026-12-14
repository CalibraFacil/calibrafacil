export const intakeKeys = {
  all: ['intake'] as const,
  laneCount: (organizationId: string, lane: string, search: string) =>
    ['intake', organizationId, 'lane-count', lane, search] as const,
}
