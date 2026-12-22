import { t } from '@lingui/core/macro'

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
  unexaminedDoubtsConfirmed = false,
) {
  const environmentalJustification = envJustification.trim()

  return {
    reason: 'Aprovado',
    environmentalJustification:
      environmentalJustification.length > 0
        ? environmentalJustification
        : undefined,
    ...(outsideScopeConfirmed ? { outsideScopeConfirmed: true } : {}),
    ...(unexaminedDoubtsConfirmed ? { unexaminedDoubtsConfirmed: true } : {}),
  }
}

export function unexaminedDoubtText(code: string): string {
  switch (code) {
    case 'DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION':
      return t`uma contribuição não normal (retangular, triangular ou em U) domina a incerteza`
    case 'DIAG_SECOND_ORDER_SIGNIFICANT':
      return t`os termos de segunda ordem do modelo são significativos`
    case 'DIAG_ZERO_COMBINED_UNCERTAINTY':
      return t`a incerteza combinada de primeira ordem é nula, e a de segunda ordem não`
    default:
      return t`o intervalo de primeira ordem está em dúvida`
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
