export function isIndependenceWaiverOffered(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const payload: unknown = Reflect.get(error, 'payload')
  if (typeof payload !== 'object' || payload === null) return false
  if (Reflect.get(payload, 'code') !== 'self_approval_blocked') return false
  const details: unknown = Reflect.get(payload, 'details')
  return (
    typeof details === 'object' &&
    details !== null &&
    Reflect.get(details, 'independence_waiver_available') === true
  )
}
