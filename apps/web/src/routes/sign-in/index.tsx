import { t } from '@lingui/core/macro'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { SignInPage } from '@/features/auth/sign-in-page'
import { hasDesktopSession } from '@/runtime/desktop-auth'
import { pageTitle } from '@/app/router/page-title'

type SignInSearch = {
  redirect?: string
  error?: string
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
    if (await hasDesktopSession()) {
      throw redirect({ to: '/dashboard' })
    }
  },
  head: () => ({
    meta: [
      { title: pageTitle(t`Entrar`) },
      {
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
