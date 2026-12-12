/** Query keys of the federated search. See `assets/keys.ts`. */
export const searchKeys = {
  /** Every search answer (⌘K and the results page). */
  all: ['global-search'] as const,
  /** What one register answered for a query, `limit` rows deep. */
  results: (fetcherId: string, query: string, limit: number) =>
    ['global-search', fetcherId, query, limit] as const,
}
