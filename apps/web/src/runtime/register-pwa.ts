import { registerSW } from 'virtual:pwa-register'
import { isDesktopRuntime } from '@/runtime/desktop'

export function registerPwa() {
  if (isDesktopRuntime()) return
  if (!('serviceWorker' in navigator)) return

  registerSW({ immediate: true })
}
