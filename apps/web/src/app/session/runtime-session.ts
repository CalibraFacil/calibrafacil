import { readSessionWithRetry } from '@calibra-facil/shared/session-retry'

import { getClientSession } from '@/lib/auth-session'
import { hasDesktopSession } from '@/runtime/desktop-auth'
import { isDesktopRuntime } from '@/runtime/desktop'

export async function hasRuntimeSession(): Promise<boolean> {
  if (isDesktopRuntime()) return hasDesktopSession()

  const { data: session } = await readSessionWithRetry(getClientSession)
  return Boolean(session)
}
