import { useState } from 'react'
import { LogOutIcon, MonitorIcon, SmartphoneIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useSettings } from '@/contexts/settings-context'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'

import { settingsFocusTarget } from './focus'
import {
  RowList,
  SettingsPage,
  SettingsRow,
  SettingsEmpty,
  SettingsLoadError,
} from './settings-page'

type SessionRow = ReturnType<typeof useSettings>['sessions'][number]

type Pending = { kind: 'one'; session: SessionRow } | { kind: 'others' } | null

function parseBrowser(userAgent: string | null | undefined) {
  if (!userAgent) return t`Dispositivo desconhecido`
  if (userAgent.includes('Edg')) return 'Edge'
  if (userAgent.includes('Firefox')) return 'Firefox'
  if (userAgent.includes('Chrome')) return 'Chrome'
  if (userAgent.includes('Safari')) return 'Safari'
  return t`Navegador desconhecido`
}

function parsePlatform(userAgent: string | null | undefined) {
  if (!userAgent) return null
  if (/iPhone|iPad|iOS/.test(userAgent)) return 'iOS'
  if (userAgent.includes('Android')) return 'Android'
  if (userAgent.includes('Windows')) return 'Windows'
  if (userAgent.includes('Mac OS')) return 'macOS'
  if (userAgent.includes('Linux')) return 'Linux'
  return null
}

function isMobileAgent(userAgent: string | null | undefined) {
  return Boolean(userAgent && /iPhone|iPad|Android|Mobile/.test(userAgent))
}

/**
 * "02 de out. de 2026, 14:30, IP 10.0.0.1": the time exactly as the row
 * shows it (the accessible name and the confirmation must match what is on
 * screen) plus the IP, which tells two sessions of one browser apart.
 */
function sessionWhen(session: SessionRow) {
  const when = formatInstant(session.createdAt, 'date-time-medium')
  const ipAddress = session.ipAddress
  return ipAddress ? t`${when}, IP ${ipAddress}` : when
}

function sessionLabel(session: SessionRow) {
  const platform = parsePlatform(session.userAgent)
  const browser = parseBrowser(session.userAgent)
  return platform ? t`${browser} em ${platform}` : browser
}

export function SecuritySettingsPage() {
  const {
    session,
    sessions,
    sessionsLoading,
    sessionsError,
    sessionsRetrying,
    retrySessions,
    revokeSession,
    revokeOtherSessions,
    isUpdating,
  } = useSettings()
  const [pending, setPending] = useState<Pending>(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const otherCount = sessions.filter((s) => s.id !== session?.id).length

  const pendingDevice =
    pending?.kind === 'one' ? sessionLabel(pending.session) : ''

  const pendingWhen =
    pending?.kind === 'one' ? sessionWhen(pending.session) : ''

  const open = (next: Exclude<Pending, null>) => {
    setPending(next)
    setDialogOpen(true)
  }

  const confirm = async () => {
    if (!pending) return
    setSubmitting(true)
    try {
      if (pending.kind === 'one') {
        await revokeSession(pending.session.id)
        toast.success(t`Sessão encerrada`)
      } else {
        await revokeOtherSessions()
        toast.success(t`Outras sessões encerradas`)
      }
      setDialogOpen(false)
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao encerrar a sessão`,
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <SettingsPage
      title={t`Segurança`}
      description={t`Os dispositivos conectados à sua conta. Encerre os que você não reconhece.`}
      meta={
        sessionsLoading || sessionsError
          ? undefined
          : [
              {
                label: plural(
                  { sessionCount: sessions.length },
                  {
                    0: '# sessões ativas',
                    one: '# sessão ativa',
                    other: '# sessões ativas',
                  },
                ),
              },
            ]
      }
      actions={
        otherCount > 0
          ? [
              {
                label: t`Encerrar outras sessões`,
                icon: LogOutIcon,
                onClick: () => open({ kind: 'others' }),
                disabled: isUpdating,
              },
            ]
          : undefined
      }
    >
      {sessionsLoading ? (
        <SessionsSkeleton />
      ) : sessionsError ? (
        <SettingsLoadError
          error={sessionsError}
          what={t`as sessões desta conta`}
          onRetry={retrySessions}
          retrying={sessionsRetrying}
        />
      ) : sessions.length === 0 ? (
        <SettingsEmpty
          icon={MonitorIcon}
          title={t`Nenhuma sessão ativa`}
          description={t`Não encontramos sessões abertas para esta conta.`}
        />
      ) : (
        <RowList aria-label={t`Sessões ativas`}>
          {/* This device first: with several identical "Chrome em Linux" rows
              it is the one people look for. */}
          {[...sessions]
            .sort(
              (a, b) =>
                Number(b.id === session?.id) - Number(a.id === session?.id),
            )
            .map((s) => {
              const current = s.id === session?.id
              const connectedAt = formatInstant(s.createdAt, 'date-time-medium')
              const deviceLabel = sessionLabel(s)
              const when = sessionWhen(s)
              return (
                <SettingsRow
                  key={s.id}
                  media={
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      {isMobileAgent(s.userAgent) ? (
                        <SmartphoneIcon aria-hidden className="size-4.5" />
                      ) : (
                        <MonitorIcon aria-hidden className="size-4.5" />
                      )}
                    </span>
                  }
                  title={sessionLabel(s)}
                  badges={
                    current ? (
                      <StatusBadge tone="ok">{t`Este dispositivo`}</StatusBadge>
                    ) : null
                  }
                  subtitle={
                    <>
                      {t`Conectado em ${connectedAt}`}
                      {s.ipAddress ? (
                        <>
                          {' · '}
                          IP <span className="font-mono">{s.ipAddress}</span>
                        </>
                      ) : null}
                    </>
                  }
                  actions={
                    current ? null : (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => open({ kind: 'one', session: s })}
                        disabled={isUpdating}
                        // Several rows read "Encerrar": the device and the time
                        // tell them apart.
                        aria-label={t`Encerrar a sessão em ${deviceLabel}, conectada em ${when}`}
                      >
                        {t`Encerrar`}
                      </Button>
                    )
                  }
                />
              )
            })}
        </RowList>
      )}

      <ConfirmActionDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        destructive
        pending={submitting}
        onConfirm={() => void confirm()}
        title={
          pending?.kind === 'one'
            ? t`Encerrar a sessão em ${pendingDevice}?`
            : plural(otherCount, {
                0: 'Encerrar 0 outras sessões?',
                one: 'Encerrar # outra sessão?',
                other: 'Encerrar # outras sessões?',
              })
        }
        description={
          pending?.kind === 'one'
            ? t`A sessão conectada em ${pendingWhen} sai da sua conta agora e precisará entrar de novo. As demais sessões continuam abertas.`
            : t`Todos os outros dispositivos saem da sua conta agora e precisarão entrar de novo. Esta sessão continua aberta.`
        }
        confirmLabel={
          pending?.kind === 'one' ? t`Encerrar sessão` : t`Encerrar sessões`
        }
        finalFocus={settingsFocusTarget}
      />
    </SettingsPage>
  )
}

function SessionsSkeleton() {
  return (
    <div
      className="divide-y overflow-hidden rounded-xl border bg-card"
      aria-busy="true"
    >
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="size-9 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  )
}
