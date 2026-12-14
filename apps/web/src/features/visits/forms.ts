import { t } from '@lingui/core/macro'

import { formatCalendarDate, formatLocale } from '@calibra-facil/shared/format'

import {
  dateInputToNoonIso,
  dateOnlyToInputValue,
} from '@calibra-facil/shared/calendar-date'

export function visitDateInputValue(scheduledAt: string | null): string {
  return dateOnlyToInputValue(scheduledAt)
}

export function formatVisitDay(scheduledAt: string | null | undefined): string {
  return formatCalendarDate(scheduledAt, 'date-medium', {
    empty: t`A confirmar`,
  })
}

function visitScheduledAtPayload(dateInput: string): string | null {
  return dateInputToNoonIso(dateInput)
}

export function buildVisitRescheduleInput(dateInput: string) {
  return { scheduledAt: visitScheduledAtPayload(dateInput) }
}

export function buildVisitConfirmInput(
  dateInput: string,
  technicianId: string,
) {
  return {
    scheduledAt: visitScheduledAtPayload(dateInput),
    technicianId: technicianId || null,
  }
}

export function buildVisitAcceptRescheduleInput(dateInput: string) {
  const scheduledAt = visitScheduledAtPayload(dateInput)
  return scheduledAt ? { scheduledAt } : null
}

function visitRequesterLabel() {
  return t`o solicitante`
}

export function visitCancelRecipients(
  visit: {
    technicianId: string | null
    technicianName: string | null
    sourceRequestId: number | null
  },
  actorUserId: string | null,
): string[] {
  const recipients: string[] = []
  if (
    visit.technicianId &&
    visit.technicianName &&
    visit.technicianId !== actorUserId
  ) {
    recipients.push(visit.technicianName)
  }
  if (visit.sourceRequestId !== null) recipients.push(visitRequesterLabel())
  return recipients
}

function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

export function visitCancelNotice(recipients: string[]): string {
  if (recipients.length === 0) return t`Ninguém será avisado.`
  if (recipients.length === 1) {
    const name = capitalizeFirst(recipients[0])
    return t`${name} será avisado.`
  }
  const names = capitalizeFirst(
    new Intl.ListFormat(formatLocale(), { type: 'conjunction' }).format(
      recipients,
    ),
  )
  return t`${names} serão avisados.`
}
