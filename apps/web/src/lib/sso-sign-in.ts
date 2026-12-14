import { calibraApi } from '@/utils/api'
import { clearDesktopSignedOut } from '@/runtime/desktop-auth'
import { sanitizeLabRedirect } from '@/lib/auth-redirect'

interface SsoSignInInput {
  organizationSlug?: string
  email?: string
  redirect?: string
}

export async function startSsoSignIn({
  organizationSlug,
  email,
  redirect,
}: SsoSignInInput): Promise<boolean> {
  try {
    const data = await calibraApi.sso.start({
      body: {
        ...(organizationSlug ? { organizationSlug } : {}),
        ...(email ? { email } : {}),
        redirectPath: sanitizeLabRedirect(redirect),
      },
    })
    if (!data.url) return false

    clearDesktopSignedOut()
    window.location.assign(data.url)
    return true
  } catch {
    return false
  }
}
