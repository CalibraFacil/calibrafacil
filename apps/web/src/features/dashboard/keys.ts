export const dashboardKeys = {
  all: ['dashboard'] as const,
  stats: (organizationId: string) =>
    ['dashboard', 'stats', organizationId] as const,
}
