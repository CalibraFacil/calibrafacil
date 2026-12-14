type EnvironmentalApprovalSnapshot = {
  withinLimits?: boolean | null
  outOfLimitsJustification?: string | null
} | null

export type JobApprovalState = {
  environmentalSnapshot?: EnvironmentalApprovalSnapshot
} | null

export function buildJobApprovalInput(
  envJustification: string,
  outsideScopeConfirmed = false,
) {
  const environmentalJustification = envJustification.trim()

  return {
    reason: 'Aprovado',
    environmentalJustification:
      environmentalJustification.length > 0
        ? environmentalJustification
        : undefined,
    ...(outsideScopeConfirmed ? { outsideScopeConfirmed: true } : {}),
  }
}

export function needsOutsideScopeConfirmation(
  verdict: string | null | undefined,
): boolean {
  return (
    verdict === 'outside' ||
    verdict === 'partly_outside' ||
    verdict === 'unverified'
  )
}

export function isJobApprovalBlockedByEnvironment(
  job: JobApprovalState,
  envJustification: string,
) {
  const environmentalSnapshot = job?.environmentalSnapshot

  return Boolean(
    environmentalSnapshot &&
    !environmentalSnapshot.withinLimits &&
    !environmentalSnapshot.outOfLimitsJustification &&
    !envJustification.trim(),
  )
}

export function isScopeViolationError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false
  const payload = Reflect.get(error, 'payload')
  if (typeof payload !== 'object' || payload === null) return false
  return Reflect.get(payload, 'code') === 'scope_violation'
}
