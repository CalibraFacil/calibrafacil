import { t } from '@lingui/core/macro'
import {
  ApproveCalibrationRequestSchema,
  ConvertCalibrationRequestSchema,
  RejectCalibrationRequestSchema,
  ReviewCalibrationRequestSchema,
} from '@calibra-facil/schemas'

import type { CalibrationRequestDetail } from '@/features/requests/types'

import type { ConversionLine } from './request-commands'

export function buildReviewPayload(
  request: Pick<CalibrationRequestDetail, 'internalNotes'>,
) {
  return ReviewCalibrationRequestSchema.parse({
    internalNotes: request.internalNotes || undefined,
  })
}

export function buildApprovePayload(
  request: Pick<CalibrationRequestDetail, 'internalNotes'>,
) {
  return ApproveCalibrationRequestSchema.parse({
    internalNotes: request.internalNotes || undefined,
  })
}

export type RejectPayloadResult =
  | {
      ok: true
      payload: ReturnType<typeof RejectCalibrationRequestSchema.parse>
    }
  | { ok: false; error: string }

export function buildRejectPayload(
  request: Pick<CalibrationRequestDetail, 'internalNotes'>,
  reason: string,
): RejectPayloadResult {
  const parsed = RejectCalibrationRequestSchema.safeParse({
    reason,
    internalNotes: request.internalNotes || undefined,
  })
  if (!parsed.success)
    return {
      ok: false,
      error: t`Informe o motivo da recusa (mínimo de 3 caracteres).`,
    }
  return { ok: true, payload: parsed.data }
}

function noonIso(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

export function buildConvertPayload(
  request: Pick<
    CalibrationRequestDetail,
    'deliveryMethod' | 'preferredVisitDate'
  >,
  lines: readonly ConversionLine[],
  dueDate: string | undefined,
) {
  const visitDay = request.preferredVisitDate?.slice(0, 10)
  return ConvertCalibrationRequestSchema.parse({
    items: lines.map((line) => ({
      itemId: line.itemId,
      serviceId: line.serviceId,
      technicianId: undefined,
      dueDate: dueDate || undefined,
    })),
    visit:
      request.deliveryMethod === 'onsite'
        ? {
            scheduledAt: visitDay ? noonIso(visitDay) : null,
            technicianId: null,
          }
        : undefined,
  })
}
