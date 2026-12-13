import { t } from '@lingui/core/macro'
import {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { labAuthClient, useSession } from '@calibra-facil/auth/client'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import { calibraApi } from '@/utils/api'
import { accountKeys } from '@/features/settings/keys'

/** An auth client failure as text for the person, in the active language. */
function authMessage(error: unknown, fallback: string): string {
  return translateUiText(authClientErrorMessage(error, fallback))
}

// =============================================================================
// TYPES
// =============================================================================

interface User {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image: string | null
}

interface SessionInfo {
  id: string
  expiresAt: Date
  createdAt: Date
  updatedAt: Date
  userAgent?: string | null
  ipAddress?: string | null
}

interface SettingsContextValue {
  user: User | null

  session: SessionInfo | null

  isLoading: boolean
  isUpdating: boolean

  error: string | null
  clearError: () => void

  updateProfile: (data: { name?: string; image?: string }) => Promise<void>

  sessions: Array<SessionInfo>
  /** First load only: a refetch keeps the list on screen (focus stays on its buttons). */
  sessionsLoading: boolean
  /** The session list could not be read: not the same as "no sessions". */
  sessionsError: unknown
  /** True while the failed list is being fetched again. */
  sessionsRetrying: boolean
  retrySessions: () => void
  refreshSessions: () => Promise<void>
  revokeSession: (sessionId: string) => Promise<void>
  revokeOtherSessions: () => Promise<void>
  revokeAllSessions: () => Promise<void>
}

/** The auth client answered the session list with an error (carries the HTTP status, like `CalibraApiError`). */
class SessionsLoadError extends Error {
  constructor(public readonly status: number | undefined) {
    super(t`Falha ao carregar as sessões`)
    this.name = 'SessionsLoadError'
  }
}

// =============================================================================
// CONTEXT
// =============================================================================

const SettingsContext = createContext<SettingsContextValue | null>(null)

export function useSettings() {
  const context = useContext(SettingsContext)
  if (!context) {
    throw new Error('useSettings must be used within SettingsProvider')
  }
  return context
}

// =============================================================================
// PROVIDER
// =============================================================================

export function SettingsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const { data: sessionData, isPending } = useSession()

  const [isUpdating, setIsUpdating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clearError = useCallback(() => {
    setError(null)
  }, [])

  const sessionsQuery = useQuery({
    queryKey: accountKeys.sessions,
    queryFn: async (): Promise<Array<SessionInfo>> => {
      const result = await labAuthClient.listSessions()
      // An error is not an empty list: the page must not say "no sessions".
      if (result.error) {
        throw new SessionsLoadError(result.error.status)
      }
      return (result.data ?? []).map((s) => ({
        id: s.id,
        expiresAt: new Date(s.expiresAt),
        createdAt: new Date(s.createdAt),
        updatedAt: new Date(s.updatedAt),
        userAgent: s.userAgent ?? null,
        ipAddress: s.ipAddress ?? null,
      }))
    },
  })

  const refreshSessions = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: accountKeys.sessions })
    await queryClient.refetchQueries({ queryKey: accountKeys.sessions })
  }, [queryClient])
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data])
  // Skeleton on the first load only: a refetch (after revoking one) must not
  // swap the list out from under the focused "Encerrar" button.
  const sessionsLoading = sessionsQuery.isPending
  // Only when there is nothing to show: a failed refresh keeps the last list.
  const sessionsFailed =
    sessionsQuery.isError && sessionsQuery.data === undefined
  const sessionsError = sessionsFailed ? sessionsQuery.error : null
  const sessionsRetrying = sessionsFailed && sessionsQuery.isFetching
  const retrySessions = useCallback(() => {
    void queryClient.refetchQueries({ queryKey: accountKeys.sessions })
  }, [queryClient])

  const updateProfile = useCallback(
    async (data: { name?: string; image?: string }) => {
      setIsUpdating(true)
      setError(null)
      try {
        const result = await labAuthClient.updateUser(data)
        if (result.error) {
          throw new Error(
            authMessage(result.error, t`Falha ao atualizar perfil`),
          )
        }
        // Session will auto-refresh from useSession
      } catch (err) {
        const message = authMessage(err, t`Falha ao atualizar perfil`)
        setError(message)
        throw new Error(message, { cause: err })
      } finally {
        setIsUpdating(false)
      }
    },
    [],
  )

  const revokeSession = useCallback(
    async (sessionId: string) => {
      setIsUpdating(true)
      setError(null)
      // Remove from local state immediately (optimistic update)
      queryClient.setQueryData<Array<SessionInfo>>(
        accountKeys.sessions,
        (prev) => (prev ?? []).filter((s) => s.id !== sessionId),
      )
      try {
        await calibraApi.sessions.revoke({ body: { sessionId: sessionId } })
        await refreshSessions()
      } catch (err) {
        const message = authMessage(err, t`Falha ao encerrar sessão`)
        setError(message)
        // Refresh sessions to restore correct state
        await refreshSessions()
        throw new Error(message, { cause: err })
      } finally {
        setIsUpdating(false)
      }
    },
    [queryClient, refreshSessions],
  )

  const revokeOtherSessions = useCallback(async () => {
    setIsUpdating(true)
    setError(null)
    try {
      const result = await labAuthClient.revokeOtherSessions()
      if (result.error) {
        throw new Error(authMessage(result.error, t`Falha ao encerrar sessões`))
      }
      // Refresh sessions to show only current session
      await refreshSessions()
    } catch (err) {
      const message = authMessage(err, t`Falha ao encerrar sessões`)
      setError(message)
      throw new Error(message, { cause: err })
    } finally {
      setIsUpdating(false)
    }
  }, [refreshSessions])

  const revokeAllSessions = useCallback(async () => {
    setIsUpdating(true)
    setError(null)
    try {
      const result = await labAuthClient.revokeSessions()
      if (result.error) {
        throw new Error(
          authMessage(result.error, t`Falha ao sair de todos os dispositivos`),
        )
      }
      // Will redirect to sign-in, so no need to update state
    } catch (err) {
      const message = authMessage(
        err,
        t`Falha ao sair de todos os dispositivos`,
      )
      setError(message)
      throw new Error(message, { cause: err })
    } finally {
      setIsUpdating(false)
    }
  }, [])

  const value = useMemo<SettingsContextValue>(
    () => ({
      user: sessionData?.user
        ? {
            id: sessionData.user.id,
            name: sessionData.user.name,
            email: sessionData.user.email,
            emailVerified: sessionData.user.emailVerified,
            image: sessionData.user.image ?? null,
          }
        : null,
      session: sessionData?.session
        ? {
            id: sessionData.session.id,
            expiresAt: new Date(sessionData.session.expiresAt),
            createdAt: new Date(sessionData.session.createdAt),
            updatedAt: new Date(sessionData.session.updatedAt),
            userAgent: null,
            ipAddress: null,
          }
        : null,
      isLoading: isPending,
      isUpdating,
      error,
      clearError,
      updateProfile,
      sessions,
      sessionsLoading,
      sessionsError,
      sessionsRetrying,
      retrySessions,
      refreshSessions,
      revokeSession,
      revokeOtherSessions,
      revokeAllSessions,
    }),
    [
      sessionData,
      isPending,
      isUpdating,
      error,
      clearError,
      updateProfile,
      sessions,
      sessionsLoading,
      sessionsError,
      sessionsRetrying,
      retrySessions,
      refreshSessions,
      revokeSession,
      revokeOtherSessions,
      revokeAllSessions,
    ],
  )

  return (
    <SettingsContext.Provider value={value}>
      {children}
    </SettingsContext.Provider>
  )
}
