import { useSyncExternalStore } from 'react'

function subscribeNever(): () => void {
  return () => {}
}

function readIsMac(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    /mac|iphone|ipad/i.test(navigator.userAgent)
  )
}

export function useIsMacPlatform(): boolean {
  return useSyncExternalStore(subscribeNever, readIsMac, () => false)
}
