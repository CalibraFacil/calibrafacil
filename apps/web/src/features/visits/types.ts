import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { VisitReschedulePreferredWindow } from '@calibra-facil/contracts'

// The visit DTOs are the contract's (`@calibra-facil/contracts`,
// `endpoints/visits.ts`).
export type {
  VisitDetail,
  VisitDetailJob,
  VisitPendingRescheduleRequest,
  VisitReschedulePreferredWindow,
  VisitStatus,
} from '@calibra-facil/contracts'

const PREFERRED_PERIOD_LABELS: Record<
  VisitReschedulePreferredWindow['period'],
  MessageDescriptor
> = {
  MORNING: msg`Manhã`,
  AFTERNOON: msg`Tarde`,
  ANY: msg`Qualquer horário`,
}

/** The period of a preferred reschedule window, in the active language. */
export function preferredPeriodLabel(
  period: VisitReschedulePreferredWindow['period'],
): string {
  return i18n._(PREFERRED_PERIOD_LABELS[period])
}
