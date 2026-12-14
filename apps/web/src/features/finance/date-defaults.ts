import {
  dateInputToNoonIso,
  todayDateInputValue,
} from '@calibra-facil/shared/calendar-date'

export function defaultContractEffectiveFrom(now: Date = new Date()) {
  return todayDateInputValue(now)
}

export function defaultReceivedAt(now: Date = new Date()) {
  return todayDateInputValue(now)
}

export function receivedAtPayload(receivedAt: string): string | null {
  return dateInputToNoonIso(receivedAt)
}
