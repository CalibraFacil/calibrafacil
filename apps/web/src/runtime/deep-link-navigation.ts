import type { AnyRouter } from '@tanstack/react-router'

export type DeepLinkBridge = {
  onDeepLink(listener: (path: string) => void): () => void
  notifyDeepLinkReady(): Promise<boolean>
}

export function subscribeToDeepLinks(
  router: Pick<AnyRouter, 'navigate'>,
  bridge: DeepLinkBridge,
) {
  const unsubscribe = bridge.onDeepLink((path) => {
    void router.navigate({ href: path })
  })

  void bridge.notifyDeepLinkReady().catch(() => undefined)

  return unsubscribe
}
