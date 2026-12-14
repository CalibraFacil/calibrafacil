export const dashboardKeys = {
  all: ['dashboard'] as const,
  stats: (organizationId: string) =>
    ['dashboard', 'stats', organizationId] as const,
  workload: (organizationId: string) =>
    ['dashboard', 'workload', organizationId] as const,
  requestProgress: (organizationId: string) =>
    ['dashboard', 'request-progress', organizationId] as const,
}
