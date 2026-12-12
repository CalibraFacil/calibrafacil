/**
 * Search of the "Nova OS" route: `?customerId=..&assetId=..` opens the intake
 * with the customer (and instrument) already chosen, as the instrument and
 * customer records' "Nova OS" does. Tolerant: an invalid value is dropped
 * (a hand-edited URL never breaks the route), and an instrument without its
 * customer is ignored (the instrument list is the customer's).
 */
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
