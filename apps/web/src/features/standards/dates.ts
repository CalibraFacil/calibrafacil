import { formatCalendarDate } from '@calibra-facil/shared/format'

import { dateOnlyToInputValue } from '@calibra-facil/shared/calendar-date'

export function formatStandardDate(
  value: string | Date | null | undefined,
): string {
  return formatCalendarDate(value)
}

export function standardDateInputValue(
  value: string | Date | null | undefined,
): string {
  return dateOnlyToInputValue(value)
}
