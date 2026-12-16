import { redirect } from '@tanstack/react-router'

import { hasRuntimeSession } from '@/app/session/runtime-session'
import { setStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'
import { readLabHandoffOrganizationId } from '@calibra-facil/shared/lab-handoff'
import { isNetworkFailure } from '@calibra-facil/shared/network-failure'

let sessionConfirmed = false

async function sessionStillHeld(): Promise<boolean> {
  try {
    sessionConfirmed = await hasRuntimeSession()
  } catch (error) {
    if (!sessionConfirmed || !isNetworkFailure(error)) throw error
  }
  return sessionConfirmed
}

function continuationHref(location: {
  pathname: string
  searchStr?: string
  hash?: string
}) {
  const search = location.searchStr ?? ''
  const hash = location.hash ?? ''
  const normalizedSearch =
    search && !search.startsWith('?') ? `?${search}` : search
  const normalizedHash = hash && !hash.startsWith('#') ? `#${hash}` : hash

  return `${location.pathname}${normalizedSearch}${normalizedHash}`
}

export async function dashboardBeforeLoad({
  location,
  preload,
}: {
  location: { pathname: string; searchStr?: string; hash?: string }
  preload?: boolean
}) {
  if (preload) return

  if (!(await sessionStillHeld())) {
    throw redirect({
      to: '/sign-in',
      search: { redirect: continuationHref(location) },
    })
  }

  adoptHandoffOrganization(location)
}

function adoptHandoffOrganization(location: {
  pathname: string
  searchStr?: string
}) {
  if (location.pathname !== '/dashboard' && location.pathname !== '/dashboard/')
    return

  const organizationId = readLabHandoffOrganizationId(location.searchStr)
  if (!organizationId) return

  setStoredDashboardOrganizationId(organizationId)
  throw redirect({ to: '/dashboard', replace: true })
}
