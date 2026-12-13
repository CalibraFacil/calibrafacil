import { t } from '@lingui/core/macro'

import type { LocalSyncConflict } from '@calibra-facil/contracts'
import { SYNC_CONFLICT_STATUS } from '@calibra-facil/schemas'

/**
 * How the desktop presents what the user decides on a sync conflict.
 *
 * "Manter nuvem" is a discard: the local change is given up on purpose, recorded with who
 * decided, when and why, kept for audit, and never sent. It is not "ignore": nothing is marked
 * as sent. The wording says what it does.
 */

export function conflictStatusLabel(status: LocalSyncConflict['status']) {
  return SYNC_CONFLICT_STATUS.label(status)
}

export type ConflictDiscardPrompt = {
  title: string
  description: string
  confirmLabel: string
  /** The change carries calibration readings: a written reason is required. */
  reasonRequired: boolean
  reasonLabel: string
}

export function getConflictDiscardPrompt(conflict: {
  regulated: boolean
}): ConflictDiscardPrompt {
  if (conflict.regulated) {
    return {
      title: t`Descartar as leituras desta calibração?`,
      description: t`As leituras ficam salvas somente neste computador e não serão enviadas à nuvem: a calibração seguirá com o que já está lá. O descarte fica registrado com seu nome, a data e o motivo, e a alteração nunca será reenviada.`,
      confirmLabel: t`Descartar leituras`,
      reasonRequired: true,
      reasonLabel: t`Motivo do descarte (obrigatório)`,
    }
  }

  return {
    title: t`Descartar sua alteração local?`,
    description: t`A versão da nuvem é mantida e esta alteração sai da fila: ela não será reenviada. O descarte fica registrado com seu nome e a data.`,
    confirmLabel: t`Descartar alteração`,
    reasonRequired: false,
    reasonLabel: t`Motivo do descarte (opcional)`,
  }
}

/** The message to show when the reason is not acceptable, or null when it is. */
export function validateDiscardReason(
  reason: string,
  required: boolean,
): string | null {
  if (required && reason.trim().length < 5) {
    return t`Informe o motivo do descarte (mínimo de 5 caracteres).`
  }
  if (reason.trim().length > 2000) {
    return t`O motivo pode ter no máximo 2000 caracteres.`
  }
  return null
}
