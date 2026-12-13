import { t } from '@lingui/core/macro'

import { NON_CONFORMANCE_MACHINE } from '@calibra-facil/schemas/machines'
import {
  labelOf,
  NC_DISPOSITION_LABELS,
  NC_TYPE_LABELS,
} from '@/features/quality/labels'
import type {
  NonConformanceDisposition,
  OotNotificationData,
  NonConformanceStatus,
} from '@/features/quality/types'

/**
 * The NC lifecycle in one place: which actions are legal in the record's
 * current state. The detail page renders what this returns — the ordering
 * rules (no resolution before disposition, no actions after resolution) are
 * enforced and tested here, not in JSX conditionals.
 */
export type NcAction = 'setDisposition' | 'resolve' | 'escalateToCapa'

export function ncAvailableActions(nc: {
  status: NonConformanceStatus
  disposition: NonConformanceDisposition
  capaId: number | null
}): NcAction[] {
  // NON_CONFORMANCE_MACHINE says what the status allows; the disposition
  // orders it (no resolution before a disposition, as the server checks).
  if (!NON_CONFORMANCE_MACHINE.canTransition(nc.status, 'resolve')) {
    return []
  }

  const actions: NcAction[] = []
  if (!nc.disposition) {
    if (NON_CONFORMANCE_MACHINE.canTransition(nc.status, 'set_disposition')) {
      actions.push('setDisposition')
    }
  } else {
    actions.push('resolve')
  }
  if (!nc.capaId) {
    actions.push('escalateToCapa')
  }

  return actions
}

export function getDispositionLabel(disposition: string | null): string {
  return labelOf(NC_DISPOSITION_LABELS, disposition) ?? t`Pendente`
}

export function getTypeLabel(type: string): string {
  return labelOf(NC_TYPE_LABELS, type) ?? type
}

export function getAcknowledgedViaLabel(
  via: NonNullable<OotNotificationData['acknowledgedVia']>,
): string {
  switch (via) {
    case 'email_link':
      return t`link do e-mail`
    case 'portal_link':
      return t`portal`
    case 'manual':
      return t`registro manual`
    default:
      return via
  }
}
