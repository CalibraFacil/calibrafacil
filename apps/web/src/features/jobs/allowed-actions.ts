import { t } from '@lingui/core/macro'

import type { JobAction, JobAllowedActions } from '@calibra-facil/contracts'

export function serverAllows(
  allowedActions: JobAllowedActions | undefined,
  action: JobAction,
  fallback: boolean,
): boolean {
  const verdict = allowedActions?.[action]
  return verdict ? verdict.allowed : fallback
}

export function approvalBlockedMessage(
  allowedActions: JobAllowedActions | undefined,
): string | null {
  const verdict = allowedActions?.approve
  if (!verdict || verdict.allowed) return null
  if (verdict.reason === 'self_approval') {
    return t`Você executou, criou ou enviou este trabalho para revisão: outro aprovador deve liberar o certificado.`
  }
  if (verdict.reason === 'permission') {
    return t`Seu papel não permite aprovar certificados.`
  }
  return null
}
