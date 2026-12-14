import type { ReactNode } from 'react'
import { useRouter } from '@tanstack/react-router'

import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { subscribeToDeepLinks } from '@/runtime/deep-link-navigation'
import {
  installHistoryShortcuts,
  shortcutPlatformFor,
} from '@/runtime/history-shortcuts'

export function DesktopLifecycleProvider({
  children,
  isDesktop,
}: {
  children: ReactNode
  isDesktop: boolean
}) {
  useDeepLinkNavigation(isDesktop)
  useHistoryShortcuts(isDesktop)

  return <>{children}</>
}

function useDeepLinkNavigation(isDesktop: boolean) {
  const router = useRouter()

  useMountEffect(() => {
    if (!isDesktop || typeof window === 'undefined') return

    const bridge = window.calibraBridge
    if (!bridge) return

    return subscribeToDeepLinks(router, bridge)
  })
}

function useHistoryShortcuts(isDesktop: boolean) {
  const router = useRouter()

  useMountEffect(() => {
    if (!isDesktop || typeof window === 'undefined') return

    const bridge = window.calibraBridge
    if (!bridge) return

    let dispose: (() => void) | null = null
    let cancelled = false

    void bridge
      .getAppInfo()
      .then((info) => {
        if (cancelled) return

        dispose = installHistoryShortcuts({
          navigator: router.history,
          platform: shortcutPlatformFor(info.platform),
          bridge,
        })
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
      dispose?.()
    }
  })
}
