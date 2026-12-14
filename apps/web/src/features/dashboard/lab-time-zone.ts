import {
  labTimeZone,
  setLabTimeZone,
} from '@calibra-facil/shared/calendar-date'

export function applyLabTimeZone(
  organization: { timeZone?: string | null } | null | undefined,
): string {
  setLabTimeZone(organization?.timeZone)
  return labTimeZone()
}
