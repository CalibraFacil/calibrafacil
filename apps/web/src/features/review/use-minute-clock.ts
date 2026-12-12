import { useSyncExternalStore } from 'react'

const MINUTE = 60_000

function subscribe(callback: () => void) {
  const timer = window.setInterval(callback, MINUTE)
  return () => window.clearInterval(timer)
}

function minuteNow() {
  return Math.floor(Date.now() / MINUTE)
}

/**
 * The current time, re-read every minute: the queue's ages ("atualizada há 2
 * dias") keep moving on a page left open, instead of freezing at mount.
 */
export function useMinuteClock(): Date {
  const minute = useSyncExternalStore(subscribe, minuteNow, minuteNow)
  return new Date(minute * MINUTE)
}
