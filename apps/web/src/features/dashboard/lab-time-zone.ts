import {
  labTimeZone,
  setLabTimeZone,
} from '@calibra-facil/shared/calendar-date'

/**
 * Makes the active laboratory's time zone the one every formatter and "today"
 * helper of this tab uses (`@calibra-facil/shared`), the way the locale is
 * activated once for the app. A laboratory without a zone (or before the
 * session names one) reads the default, America/Sao_Paulo. Returns the zone in
 * force, which the layout keys its pages on.
 */
export function applyLabTimeZone(
  organization: { timeZone?: string | null } | null | undefined,
): string {
  setLabTimeZone(organization?.timeZone)
  return labTimeZone()
}
