import { t } from '@lingui/core/macro'

import { formatCalendarDate, formatLocale } from '@calibra-facil/shared/format'

import {
  dateInputToNoonIso,
  dateOnlyToInputValue,
} from '@calibra-facil/shared/calendar-date'

/**
 * The visit's scheduled day is picked in a `<input type="date">` ("2026-08-10")
 * but the API stores an instant. Sending the bare date makes the server parse
 * it as UTC midnight, which every screen then shows as the evening before in
 * Brazil, so the typed day travels as local noon.
 */

/**
 * The scheduled day as the date field's value. Visits saved before the typed
 * day travelled as local noon are stored at UTC midnight and name that day.
 */
export function visitDateInputValue(scheduledAt: string | null): string {
  return dateOnlyToInputValue(scheduledAt)
}

/** The scheduled day for a visit row: "10 de ago. de 2026". */
export function formatVisitDay(scheduledAt: string | null | undefined): string {
  return formatCalendarDate(scheduledAt, 'date-medium', {
    empty: t`A confirmar`,
  })
}

/** Empty or invalid input leaves the schedule untouched (`null`). */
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

/**
 * Who hears about a cancelled visit, mirroring the VISIT_CANCELLED recipe
 * (`packages/notifications/src/recipes/visit.ts`): the technician only when the
 * visit has one and they are not the person cancelling, and the portal user who
 * submitted the request behind the visit (a visit the lab opened by itself has
 * no portal user to write to).
 *
 * The visit detail does not carry who submitted the request, and the recipe
 * skips them when they are the one cancelling (`requestSubmittedBy !== actor`),
 * so a source request only says that a requester exists: they are named by role
 * ("o solicitante"), never by the customer's name, since the person written to
 * is a user of the customer's portal, not the customer record.
 */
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

/** The first sentence of the cancel confirmation: who is notified, or that nobody is. */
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
