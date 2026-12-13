import { t } from '@lingui/core/macro'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { labPasskey } from '@calibra-facil/auth/client'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import { type UserPasskey } from './types'
import { passkeyKeys } from './keys'

/**
 * A failed passkey call as one error: the pt-BR text (a connection failure or a
 * 5xx never reaches a person as "Failed to fetch" / "Internal Server Error")
 * plus the HTTP status, which `SettingsLoadError` reads to tell "no access"
 * from "try again".
 */
export class PasskeyRequestError extends Error {
  readonly status: number | undefined
  /** The passkey client's WebAuthn code (`ERROR_*`, `UNKNOWN_ERROR`), kept so a
   * second `authClientErrorMessage(error)` reads the same passkey text. */
  readonly code: string | undefined

  constructor(cause: unknown, fallback: string) {
    super(translateUiText(authClientErrorMessage(cause, fallback)))
    this.name = 'PasskeyRequestError'
    const read = (key: string): unknown =>
      typeof cause === 'object' && cause !== null
        ? Reflect.get(cause, key)
        : undefined
    const code = read('code')
    const status = read('status')
    const clientSide =
      typeof code === 'string' &&
      (code.startsWith('ERROR_') || code === 'UNKNOWN_ERROR')
    this.code = clientSide ? code : undefined
    // A WebAuthn failure happened in the browser: its client-side "500" must not
    // read as a server fault anywhere this error is shown again.
    this.status = !clientSide && typeof status === 'number' ? status : undefined
  }
}

/** Runs one auth-client call; whatever fails (returned or thrown) becomes a `PasskeyRequestError`. */
async function passkeyCall<T extends { error?: unknown }>(
  call: () => Promise<T>,
  fallback: string,
): Promise<T> {
  let result: T
  try {
    result = await call()
  } catch (error) {
    throw new PasskeyRequestError(error, fallback)
  }
  if (result?.error) throw new PasskeyRequestError(result.error, fallback)
  return result
}

function toIsoString(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string') return value
  return null
}

async function fetchUserPasskeys(): Promise<UserPasskey[]> {
  const result = await passkeyCall(
    () => labPasskey.listUserPasskeys(),
    t`Não foi possível carregar suas passkeys.`,
  )

  return (result.data ?? []).map((passkey) => ({
    id: passkey.id,
    name: passkey.name ?? null,
    deviceType: passkey.deviceType ?? null,
    backedUp: Boolean(passkey.backedUp),
    createdAt: toIsoString(passkey.createdAt),
    aaguid: passkey.aaguid ?? null,
  }))
}

export function passkeysQueryOptions() {
  return queryOptions({
    queryKey: passkeyKeys.list,
    queryFn: fetchUserPasskeys,
  })
}

export function useUserPasskeys() {
  return useQuery(passkeysQueryOptions())
}

// Register a new passkey against the current session. No authenticatorAttachment
// or context token — a logged-in addPasskey resolves to the session user, so the
// OS offers every provider (Apple, Google, 1Password, Bitwarden, security keys).
export function useAddPasskey() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (name: string) => {
      const result = await passkeyCall(
        () => labPasskey.addPasskey({ name }),
        t`Não foi possível criar a passkey.`,
      )
      return result?.data ?? null
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: passkeyKeys.list }),
  })
}

export function useRenamePasskey() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (input: { id: string; name: string }) => {
      const result = await passkeyCall(
        () => labPasskey.updatePasskey({ id: input.id, name: input.name }),
        t`Não foi possível renomear a passkey.`,
      )
      return result.data
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: passkeyKeys.list }),
  })
}

export function useDeletePasskey() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: async (id: string) => {
      const result = await passkeyCall(
        () => labPasskey.deletePasskey({ id }),
        t`Não foi possível remover a passkey.`,
      )
      return result.data
    },
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: passkeyKeys.list }),
  })
}
