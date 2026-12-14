import { useBlocker } from '@tanstack/react-router'
import type { ReactNode } from 'react'

type UnsavedChangesBlocker =
  | { status: 'idle' }
  | { status: 'blocked'; proceed: () => void; reset: () => void }

export type UnsavedChangesGateProps = {
  shouldBlock: () => boolean
  children: (blocker: UnsavedChangesBlocker) => ReactNode
}

export type UnsavedChangesGate = (props: UnsavedChangesGateProps) => ReactNode

export function NoUnsavedChangesGate({ children }: UnsavedChangesGateProps) {
  return children({ status: 'idle' })
}

export function TanStackUnsavedChangesGate({
  shouldBlock,
  children,
}: UnsavedChangesGateProps) {
  const resolver = useBlocker({
    shouldBlockFn: () => shouldBlock(),
    enableBeforeUnload: false,
    withResolver: true,
  })

  return children(
    resolver.status === 'blocked'
      ? {
          status: 'blocked',
          proceed: resolver.proceed,
          reset: resolver.reset,
        }
      : { status: 'idle' },
  )
}
