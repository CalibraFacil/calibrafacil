export const navCountKeys = {
  all: ['nav-counts'] as const,
  batch: (organizationId: string, lists: readonly unknown[]) =>
    ['nav-counts', organizationId, lists] as const,
}
