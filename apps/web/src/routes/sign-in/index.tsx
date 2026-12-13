import { t } from '@lingui/core/macro'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { SignInPage } from '@/features/auth/sign-in-page'
import { hasDesktopSession } from '@/runtime/desktop-auth'

type SignInSearch = {
  redirect?: string
  /** Better Auth's error code, appended when a sign-in fails. */
  error?: string
  /** `sso`: the error is an SSO one (`POST /api/sso/start`'s errorCallbackURL). */
  source?: string
}

function optionalString(value: unknown) {
  return typeof value === 'string' ? value : undefined
}

export const Route = createFileRoute('/sign-in/')({
  validateSearch: (search: Record<string, unknown>): SignInSearch => ({
    redirect: optionalString(search.redirect),
    error: optionalString(search.error),
    source: optionalString(search.source),
  }),
  beforeLoad: async () => {
    // Only the desktop has a session worth skipping sign-in for (a local
    // snapshot); `hasDesktopSession` is false in the cloud web app.
    if (await hasDesktopSession()) {
      throw redirect({ to: '/dashboard' })
    }
  },
  head: () => ({
    meta: [
      {
        title: t`Entrar | CalibraFácil`,
        name: 'description',
        content: t`Entrar em sua conta CalibraFácil`,
      },
    ],
  }),
  component: SignInRoute,
})

function SignInRoute() {
  const { redirect: redirectTo, error, source } = Route.useSearch()
  return (
    <SignInPage
      redirect={redirectTo}
      ssoError={source === 'sso' ? (error ?? 'unknown') : undefined}
    />
  )
}
