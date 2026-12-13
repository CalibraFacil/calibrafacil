import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useQuery } from '@tanstack/react-query'
import { useSession } from '@calibra-facil/auth/client'
import { authClientErrorMessage } from '@calibra-facil/auth/error-messages'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { FingerprintPatternIcon, XIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'

import { passkeysQueryOptions, useAddPasskey } from '../queries'
import { defaultPasskeyName } from '../forms'
import { isWebAuthnSupported } from '../webauthn'

const DISMISS_KEY_PREFIX = 'cf:passkey-nudge-dismissed:'

function dismissKey(userId: string): string {
  return `${DISMISS_KEY_PREFIX}${userId}`
}

// "Agora não" snoozes the nudge for this user in this browser for 30 days:
// asking again on every login would be nagging. It still never leaks across
// users, and the passkeys settings page is always there.
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000

function readDismissed(userId: string, now = Date.now()): boolean {
  try {
    const at = Number(window.localStorage.getItem(dismissKey(userId)))
    return Number.isFinite(at) && at > 0 && now - at < SNOOZE_MS
  } catch {
    return false
  }
}

function writeDismissed(userId: string): void {
  try {
    window.localStorage.setItem(dismissKey(userId), String(Date.now()))
  } catch {
    // Best-effort; if storage is unavailable the banner simply reappears.
  }
}

/**
 * Discovery surface for passkeys: an inline, dismissible nudge, shown ONLY
 * when the signed-in user has no passkey yet and the browser supports
 * WebAuthn. Creating a passkey here clears the list query and the nudge
 * self-hides; "Agora não" (×) snoozes it for 30 days.
 *
 * `variant="foot"` is the compact strip at the foot of the lab app's views
 * panel (spec §2.4: out of the home's main column); `banner` is the full-width
 * row.
 */
export function PasskeyNudgeBanner({
  variant = 'banner',
}: {
  variant?: 'banner' | 'foot'
} = {}) {
  const { data: session } = useSession()
  const userId = session?.user?.id
  const webAuthnSupported = isWebAuthnSupported()

  const passkeysQuery = useQuery({
    ...passkeysQueryOptions(),
    enabled: webAuthnSupported && Boolean(userId),
  })
  const addPasskey = useAddPasskey()

  const [locallyDismissed, setLocallyDismissed] = useState(false)
  const dismissed = locallyDismissed || (userId ? readDismissed(userId) : false)

  const hasNoPasskey =
    passkeysQuery.isSuccess && (passkeysQuery.data?.length ?? 0) === 0

  if (!webAuthnSupported || !userId || dismissed || !hasNoPasskey) {
    return null
  }

  async function handleCreate() {
    try {
      await addPasskey.mutateAsync(defaultPasskeyName(new Date()))
      toast.success(t`Passkey criada com sucesso.`)
    } catch (error) {
      toast.error(
        translateUiText(
          authClientErrorMessage(error, t`Não foi possível criar a passkey.`),
        ),
      )
    }
  }

  function handleDismiss() {
    if (userId) writeDismissed(userId)
    setLocallyDismissed(true)
  }

  if (variant === 'foot') {
    return (
      <section
        aria-label={t`Configurar passkey`}
        className="flex flex-col gap-2 rounded-lg bg-sidebar-accent p-2.5"
      >
        <div className="flex items-start gap-2">
          <FingerprintPatternIcon
            aria-hidden
            className="mt-px size-4 shrink-0 text-muted-foreground"
          />
          <p className="min-w-0 flex-1 text-xs">
            {t`Entre mais rápido com uma passkey, sem código por e-mail.`}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="-my-1 -me-1 text-muted-foreground"
            aria-label={t`Agora não`}
            onClick={handleDismiss}
            disabled={addPasskey.isPending}
          >
            <XIcon aria-hidden />
          </Button>
        </div>
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="self-start"
          onClick={handleCreate}
          loading={addPasskey.isPending}
        >
          {t`Criar passkey`}
        </Button>
      </section>
    )
  }

  return (
    <section
      aria-label={t`Configurar passkey`}
      className="flex flex-col gap-3 rounded-xl border bg-card px-4 py-3 shadow-xs/5 sm:flex-row sm:items-center sm:gap-4"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/8 text-primary dark:bg-primary/16">
          <FingerprintPatternIcon aria-hidden className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-medium">
            {t`Entre mais rápido com uma passkey`}
          </p>
          <p className="text-sm text-muted-foreground">
            {t`Face ID, Touch ID ou o gerenciador de senhas, sem código por e-mail.`}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={handleDismiss}
          disabled={addPasskey.isPending}
        >
          {t`Agora não`}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={handleCreate}
          loading={addPasskey.isPending}
        >
          {t`Criar passkey`}
        </Button>
      </div>
    </section>
  )
}
