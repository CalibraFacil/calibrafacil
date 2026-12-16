import { isDesktopRuntime as detectDesktopRuntime } from '@calibra-facil/client-runtime/desktop-runtime'

export function isDesktopRuntime() {
  return detectDesktopRuntime()
}
