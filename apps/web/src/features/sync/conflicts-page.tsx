import { plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'

import { CircleCheckIcon, CloudIcon, TriangleAlertIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { BlockedEventsSection } from '@/features/sync/components/blocked-events-section'
import { DeadEventsSection } from '@/features/sync/components/dead-events-section'
import { useOpenSyncConflictsData } from '@/features/sync/queries'
import { calibraApi } from '@/utils/api'
import { useSyncStatus } from '@/runtime/sync-status'
import {
  buildSyncConflictFieldDiffs,
  getSyncConflictEditTarget,
  type SyncConflictEditTarget,
  type SyncConflictFieldDiff,
} from '@/runtime/sync-conflict-actions'
import {
  conflictStatusLabel,
  getConflictDiscardPrompt,
  validateDiscardReason,
} from '@/runtime/sync-conflict-discard'
import { getSyncConflictReturnSearch } from '@/runtime/sync-conflict-return-search'
import { formatInstant } from '@calibra-facil/shared/format'

export function SyncConflictsPage() {
  const sync = useSyncStatus()
  const conflictsQuery = useOpenSyncConflictsData({
    enabled: sync.isDesktop,
  })
  const [discarding, setDiscarding] = useState<{
    id: string
    reason: string
  } | null>(null)
  const resolveMutation = useMutation({
    mutationFn: (input: {
      id: string
      status: 'resolved' | 'discarded_by_user'
      reason?: string
    }) => calibraApi.sync.resolveConflict(input.id, input.status, input.reason),
    onSuccess: async (_data, variables) => {
      setDiscarding(null)
      await Promise.all([conflictsQuery.refetch(), sync.refresh()])
      toast.success(
        variables.status === 'discarded_by_user'
          ? t`Alteração local descartada. O descarte ficou registrado e ela não será reenviada.`
          : t`Alteração local liberada para nova tentativa.`,
      )
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao resolver conflito de sincronização.`,
      )
    },
  })

  const description = t`Alterações feitas offline que a nuvem recusou ou que outra pessoa mudou ao mesmo tempo. Cada uma espera a sua decisão antes de a sincronização voltar ao normal.`
  const title = t`Conflitos de sincronização`

  if (!sync.isDesktop) {
    return (
      <PageContainer width="narrow">
        <PageHeader title={title} />
        <Card>
          <EmptyState
            icon={CloudIcon}
            title={t`Disponível no aplicativo desktop`}
            description={t`Esta fila guarda as alterações feitas offline no computador do laboratório. No navegador, tudo vai direto para a nuvem e não há conflitos a resolver.`}
          />
        </Card>
      </PageContainer>
    )
  }

  if (conflictsQuery.isLoading) {
    return (
      <PageContainer aria-busy="true">
        <PageHeader title={title} description={description} />
        <Skeleton className="h-48 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </PageContainer>
    )
  }

  if (conflictsQuery.error) {
    return (
      <PageContainer>
        <PageHeader title={title} description={description} />
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar os conflitos locais.`}</AlertTitle>
          <AlertDescription>
            {conflictsQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={conflictsQuery.isFetching}
              onClick={() => void conflictsQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const conflicts = conflictsQuery.data?.data ?? []

  return (
    <PageContainer>
      <PageHeader
        title={title}
        titleAdornment={
          <StatusBadge tone={conflicts.length > 0 ? 'critical' : 'ok'}>
            {plural(conflicts.length, {
              0: '0 abertos',
              one: '# aberto',
              other: '# abertos',
            })}
          </StatusBadge>
        }
        description={description}
      />

      {conflicts.length === 0 ? (
        <Card>
          <EmptyState
            size="sm"
            icon={CircleCheckIcon}
            title={t`Nenhum conflito aberto no banco local.`}
            description={t`Tudo o que foi feito offline já chegou à nuvem ou aguarda o próximo envio.`}
          />
        </Card>
      ) : (
        conflicts.map((conflict) => {
          const editTarget = getSyncConflictEditTarget(conflict)
          const entity = entityLabel(conflict.entityType)
          const entityId = conflict.entityId
          const conflictType = conflictTypeLabel(conflict.conflictType)
          const createdAt = formatInstant(conflict.createdAt, 'date-time')

          return (
            <Card key={conflict.id}>
              <CardHeader>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <CardTitle className="text-base">
                      {t`${entity} · ${entityId}`}
                    </CardTitle>
                    <CardDescription>
                      {t`${conflictType} · criado em ${createdAt}`}
                    </CardDescription>
                  </div>
                  <StatusBadge tone="warning" className="shrink-0">
                    {conflictStatusLabel(conflict.status)}
                  </StatusBadge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <ConflictSummary conflict={conflict} />
                <div className="grid gap-4 md:grid-cols-2">
                  <PayloadPanel
                    title={t({
                      message: 'Local',
                      context: 'the copy on this computer',
                    })}
                    value={conflict.localPayload}
                  />
                  <PayloadPanel
                    title={t`Nuvem`}
                    value={conflict.remotePayload}
                  />
                </div>
                {discarding?.id === conflict.id ? (
                  <DiscardConflictForm
                    regulated={conflict.regulated}
                    reason={discarding.reason}
                    busy={resolveMutation.isPending}
                    onReasonChange={(reason) =>
                      setDiscarding({ id: conflict.id, reason })
                    }
                    onCancel={() => setDiscarding(null)}
                    onConfirm={() =>
                      resolveMutation.mutate({
                        id: conflict.id,
                        status: 'discarded_by_user',
                        reason: discarding.reason.trim() || undefined,
                      })
                    }
                  />
                ) : (
                  <div className="flex flex-wrap justify-end gap-2">
                    {editTarget ? (
                      <ConflictEditButton
                        target={editTarget}
                        conflictId={conflict.id}
                      />
                    ) : null}
                    <Button
                      variant="outline"
                      onClick={() =>
                        setDiscarding({ id: conflict.id, reason: '' })
                      }
                      disabled={resolveMutation.isPending}
                    >
                      {t`Descartar minha alteração`}
                    </Button>
                    <Button
                      onClick={() =>
                        resolveMutation.mutate({
                          id: conflict.id,
                          status: 'resolved',
                        })
                      }
                      disabled={resolveMutation.isPending}
                    >
                      {t`Tentar novamente com local`}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          )
        })
      )}

      <DeadEventsSection />
      <BlockedEventsSection />
    </PageContainer>
  )
}

function DiscardConflictForm({
  regulated,
  reason,
  busy,
  onReasonChange,
  onCancel,
  onConfirm,
}: {
  regulated: boolean
  reason: string
  busy: boolean
  onReasonChange: (reason: string) => void
  onCancel: () => void
  onConfirm: () => void
}) {
  const prompt = getConflictDiscardPrompt({ regulated })
  const problem = validateDiscardReason(reason, prompt.reasonRequired)

  return (
    <div
      role="alert"
      className={cn(
        'space-y-3 rounded-xl border p-4',
        STATUS_TONE.critical.alert,
      )}
    >
      <p className="text-sm font-medium">{prompt.title}</p>
      <p className="text-sm text-muted-foreground">{prompt.description}</p>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">{prompt.reasonLabel}</span>
        <Textarea
          value={reason}
          onChange={(event) => onReasonChange(event.target.value)}
          aria-invalid={reason.length > 0 && problem !== null}
        />
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          {t`Cancelar`}
        </Button>
        <Button
          variant="destructive"
          onClick={onConfirm}
          disabled={busy || problem !== null}
        >
          {prompt.confirmLabel}
        </Button>
      </div>
    </div>
  )
}

function ConflictEditButton({
  target,
  conflictId,
}: {
  target: SyncConflictEditTarget
  conflictId: string
}) {
  const search = getSyncConflictReturnSearch(conflictId)

  switch (target.kind) {
    case 'asset':
      return (
        <Button
          variant="outline"
          render={
            <Link
              to="/dashboard/assets/$id/edit"
              params={{ id: target.id }}
              search={search}
            />
          }
        >
          {t`Editar antes de tentar`}
        </Button>
      )
    case 'calibration_job':
      return (
        <Button
          variant="outline"
          render={
            <Link
              to="/dashboard/jobs/$id/execute"
              params={{ id: target.id }}
              search={search}
            />
          }
        >
          {t`Editar antes de tentar`}
        </Button>
      )
    case 'customer':
      return (
        <Button
          variant="outline"
          render={
            <Link
              to="/dashboard/clients/$id/info"
              params={{ id: target.id }}
              search={search}
            />
          }
        >
          {t`Editar antes de tentar`}
        </Button>
      )
    case 'service_order':
      return (
        <Button
          variant="outline"
          render={
            <Link
              to="/dashboard/service-orders/$publicId"
              params={{ publicId: target.id }}
              search={search}
            />
          }
        >
          {t`Editar antes de tentar`}
        </Button>
      )
  }
}

function ConflictSummary({
  conflict,
}: {
  conflict: {
    entityType: string
    entityId: string
    localPayload: unknown
    remotePayload: unknown
  }
}) {
  const diffs = buildSyncConflictFieldDiffs(conflict)

  if (diffs.length === 0) return null

  return (
    <div className="overflow-x-auto rounded-xl border">
      <div className="grid min-w-[36rem] grid-cols-[minmax(7rem,0.85fr)_minmax(0,1fr)_minmax(0,1fr)_7rem] gap-3 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground">
        <span>{t`Campo`}</span>
        <span>{t`Alteração local`}</span>
        <span>{t`Estado na nuvem`}</span>
        <span>{t`Diferença`}</span>
      </div>
      <div className="min-w-[36rem] divide-y">
        {diffs.map((diff) => (
          <ConflictDiffRow key={diff.key} diff={diff} />
        ))}
      </div>
    </div>
  )
}

function ConflictDiffRow({ diff }: { diff: SyncConflictFieldDiff }) {
  return (
    <div className="grid grid-cols-[minmax(7rem,0.85fr)_minmax(0,1fr)_minmax(0,1fr)_7rem] gap-3 px-3 py-2 text-sm">
      <div className="font-medium">{diff.label}</div>
      <div className="min-w-0 truncate text-muted-foreground">
        {diff.localValue}
      </div>
      <div className="min-w-0 truncate text-muted-foreground">
        {diff.remoteValue}
      </div>
      <div>
        <StatusBadge tone={diff.state === 'changed' ? 'warning' : 'neutral'}>
          {diffStateLabel(diff.state)}
        </StatusBadge>
      </div>
    </div>
  )
}

function PayloadPanel({ title, value }: { title: string; value: unknown }) {
  return (
    <details className="rounded-xl border bg-muted/30 p-3">
      <summary className="cursor-pointer text-sm font-medium">
        {t`Payload bruto · ${title}`}
      </summary>
      <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap break-words text-xs text-muted-foreground">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  )
}

function entityLabel(value: string) {
  const labels: Record<string, string> = {
    asset: t`Instrumento`,
    attachment: t`Anexo`,
    calibration_job: t`Calibração`,
    customer: t`Cliente`,
    service_order: t`Ordem de serviço`,
  }

  return labels[value] ?? value
}

function conflictTypeLabel(value: string) {
  const labels: Record<string, string> = {
    concurrent_update: t`Atualização concorrente`,
    deleted_remotely: t`Removido na nuvem`,
    missing_remote_dependency: t`Dependência ausente na nuvem`,
    status_transition: t`Transição de status`,
    validation_failed: t`Validação recusada`,
  }

  return labels[value] ?? value
}

function diffStateLabel(value: SyncConflictFieldDiff['state']) {
  const labels: Record<SyncConflictFieldDiff['state'], string> = {
    changed: t`Diferente`,
    local_only: t`Só local`,
    remote_only: t`Só nuvem`,
    same: t`Igual`,
  }

  return labels[value]
}
