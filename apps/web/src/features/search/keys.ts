export const searchKeys = {
  all: ['global-search'] as const,
  results: (fetcherId: string, query: string, limit: number) =>
    ['global-search', fetcherId, query, limit] as const,
}
