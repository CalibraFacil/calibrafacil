export type NewServiceOrderSearch = {
  customerId?: number
  assetId?: number
}

function toPositiveInt(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function parseNewServiceOrderSearch(
  input: Record<string, unknown>,
): NewServiceOrderSearch {
  const customerId = toPositiveInt(input.customerId)
  if (customerId === undefined) return {}
  const assetId = toPositiveInt(input.assetId)
  return assetId === undefined ? { customerId } : { customerId, assetId }
}
