import { t } from '@lingui/core/macro'
import {
  ApproveCalibrationRequestSchema,
  ConvertCalibrationRequestSchema,
  RejectCalibrationRequestSchema,
  ReviewCalibrationRequestSchema,
} from '@calibra-facil/schemas'

import type { CalibrationRequestDetail } from '@/features/requests/types'

import type { ConversionLine } from './request-commands'

/**
 * Request command payloads, parsed with the API's own schemas before they are
 * sent (regulated workflow: schema-first, testable outside JSX).
 *
 * The API stores `internalNotes || null` on every triage command, so each
 * payload re-sends the notes the request already has: omitting them would
 * erase them.
 */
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

/** A rejection needs a reason (at least 3 characters, kept in the history). */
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

/** Noon of a calendar day: the visit's scheduled moment (an instant). */
function noonIso(day: string): string {
  return new Date(`${day}T12:00:00`).toISOString()
}

/**
 * The conversion the request page would send with its defaults untouched:
 * each item's one compatible service, no technician, the asked-for (or
 * visit) date; for an on-site request, one visit on the preferred date with
 * no technician yet.
 */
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
      // A calendar day travels as the day ("2026-10-15").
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
