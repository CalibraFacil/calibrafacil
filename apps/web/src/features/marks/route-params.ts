export type ReceiveSearch = { series?: string }

export function parseReceiveSearch(
  input: Record<string, unknown>,
): ReceiveSearch {
  return typeof input.series === 'string' && input.series.length > 0
    ? { series: input.series.slice(0, 80) }
    : {}
}
