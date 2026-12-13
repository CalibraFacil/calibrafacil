import { plural, t } from '@lingui/core/macro'

import {
  CALIBRATION_REQUEST_STATUS,
  type CalibrationRequestStatus,
} from '@calibra-facil/schemas/machines'
import type { Stage } from '@calibra-facil/ui/stage-tracker'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import type { CalibrationRequestDetail } from '@/features/requests/types'

/**
 * The request machine's main line (`CALIBRATION_REQUEST_MACHINE`): PENDING →
 * UNDER_REVIEW → APPROVED → CONVERTED. A rejection ends it at the decision,
 * drawn as a blocked "Aprovada" stage with the reason.
 */
const REQUEST_STAGE_ORDER = [
  'PENDING',
  'UNDER_REVIEW',
  'APPROVED',
  'CONVERTED',
] as const satisfies readonly CalibrationRequestStatus[]

export function requestStages(
  request: Pick<CalibrationRequestDetail, 'status' | 'rejectionReason'>,
): Stage[] {
  const rejected = request.status === 'REJECTED'
  const rejectionReason = request.rejectionReason
  const current = rejected
    ? REQUEST_STAGE_ORDER.indexOf('APPROVED')
    : REQUEST_STAGE_ORDER.findIndex((status) => status === request.status)
  return REQUEST_STAGE_ORDER.map((status, index) => {
    const label = CALIBRATION_REQUEST_STATUS.label(status)
    if (index < current || (status === 'CONVERTED' && index === current)) {
      return { id: status, label, state: 'done' }
    }
    if (index > current) return { id: status, label, state: 'todo' }
    if (rejected) {
      // The decision went the other way: the stage reads as the outcome.
      return {
        id: status,
        label: CALIBRATION_REQUEST_STATUS.label('REJECTED'),
        state: 'blocked',
        reason: rejectionReason ? t`Recusada: ${rejectionReason}` : t`Recusada`,
      }
    }
    return { id: status, label, state: 'current' }
  })
}

export type RequestNextStep = {
  sentence: string
  actionLabel?: string
  /** Why this role gets no button (it cannot run the command). */
  blockedReason?: string
}

/**
 * The legal next command of a request for this user, as a sentence and the
 * label of the link to the request page that runs it (approve, reject and
 * convert ask for their details and reasons there, never in the peek). Triage
 * needs `request.update`, conversion `request.convert`: a member only reads.
 */
export function requestNextStep(
  request: Pick<CalibrationRequestDetail, 'status' | 'items'>,
  can: PeekCan,
): RequestNextStep {
  const triage = (step: { sentence: string; actionLabel: string }) =>
    can({ request: ['update'] })
      ? step
      : {
          sentence: step.sentence,
          blockedReason: t`Seu papel não permite triar solicitações.`,
        }
  switch (request.status) {
    case 'PENDING':
      return triage({
        sentence: t`Próximo: analisar o pedido e os instrumentos.`,
        actionLabel: t`Analisar solicitação`,
      })
    case 'UNDER_REVIEW':
      return triage({
        sentence: t`Próximo: aprovar ou recusar, com o motivo.`,
        actionLabel: t`Decidir`,
      })
    case 'APPROVED':
      return can({ request: ['convert'] })
        ? {
            sentence: t`Próximo: converter os instrumentos em calibrações.`,
            actionLabel: t`Converter em calibrações`,
          }
        : {
            sentence: t`Próximo: converter os instrumentos em calibrações.`,
            blockedReason: t`Seu papel não permite converter solicitações.`,
          }
    case 'REJECTED':
      return { sentence: t`Solicitação recusada.` }
    case 'CONVERTED': {
      const converted = request.items.filter(
        (item) => item.convertedJobId !== null,
      ).length
      return {
        sentence: plural(converted, {
          0: 'Convertida em 0 calibrações.',
          one: 'Convertida em # calibração.',
          other: 'Convertida em # calibrações.',
        }),
      }
    }
  }
}

/** The request's events, newest first, from the timestamps the detail returns. */
export function requestPeekEvents(
  request: CalibrationRequestDetail,
): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: 'submitted',
      type: 'created',
      title: t`Solicitação enviada`,
      actor: request.submittedByName ?? undefined,
      at: request.submittedAt,
    },
  ]
  if (request.reviewedAt) {
    events.push({
      id: 'reviewed',
      type: 'status',
      title: t`Em análise`,
      actor: request.reviewedByName ?? undefined,
      at: request.reviewedAt,
    })
  }
  if (request.approvedAt) {
    events.push({
      id: 'approved',
      type: 'status',
      title: t`Aprovada`,
      actor: request.approvedByName ?? undefined,
      at: request.approvedAt,
      tone: 'ok',
    })
  }
  if (request.rejectedAt) {
    events.push({
      id: 'rejected',
      type: 'status',
      title: t`Recusada`,
      actor: request.rejectedByName ?? undefined,
      meta: request.rejectionReason ?? undefined,
      at: request.rejectedAt,
      tone: 'critical',
    })
  }
  if (request.convertedAt) {
    events.push({
      id: 'converted',
      type: 'status',
      title: t`Convertida em calibrações`,
      actor: request.convertedByName ?? undefined,
      at: request.convertedAt,
    })
  }
  return events.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  )
}
