export type NewJobSearch = {
  customerId?: number
  assetId?: number
  serviceOrderId?: number
}

function toPositiveInt(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed <= 0) return undefined
  return parsed
}

export function parseNewJobSearch(
  input: Record<string, unknown>,
): NewJobSearch {
  const search: NewJobSearch = {}

  const customerId = toPositiveInt(input.customerId)
  if (customerId !== undefined) search.customerId = customerId

  const assetId = toPositiveInt(input.assetId)
  if (assetId !== undefined) search.assetId = assetId

  const serviceOrderId = toPositiveInt(input.serviceOrderId)
  if (serviceOrderId !== undefined) search.serviceOrderId = serviceOrderId

  return search
}
