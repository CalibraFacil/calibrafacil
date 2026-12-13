import { calibraApi } from '@/utils/api'
import { clearDesktopSignedOut } from '@/runtime/desktop-auth'
import { sanitizeLabRedirect } from '@/lib/auth-redirect'

interface SsoSignInInput {
  /** The laboratory. Absent: the instance's own laboratory (one-button sign-in). */
  organizationSlug?: string
  /** Sent to the IdP as a login hint. */
  email?: string
  /** Where to land after signing in (a dashboard path). */
  redirect?: string
}

/**
 * Asks the API for the identity provider's sign-in URL and sends the browser
 * there. The API's answer also sets the state cookie the provider's callback
 * checks. False when the sign-in could not start (the page stays, to say so).
 */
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
