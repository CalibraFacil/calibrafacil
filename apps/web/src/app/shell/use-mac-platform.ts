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

/**
 * Whether the platform shows ⌘ (macOS/iOS): the same check as
 * `useIsMacPlatform` in `packages/ui/src/components/keyboard.ts`, which the
 * package does not export yet (it is internal to the ActionPanel and
 * SplitView). Kept identical so the shell and the primitives agree; replace
 * with the package's once it has a subpath. Not `navigator.platform`
 * (deprecated, and wrong on iPadOS).
 */
export function useIsMacPlatform(): boolean {
  return useSyncExternalStore(subscribeNever, readIsMac, () => false)
}
