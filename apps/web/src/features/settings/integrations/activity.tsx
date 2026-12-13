import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Badge } from '@calibra-facil/ui/badge'
import {
  INTEGRATION_SYNC_ITEM_STATUS,
  INTEGRATION_SYNC_STATUS,
} from '@calibra-facil/shared'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Button } from '@calibra-facil/ui/button'
import { ScrollArea } from '@calibra-facil/ui/scroll-area'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { integrationRunItemsQueryOptions } from '@/features/settings/queries'
import {
  formatIntegrationDateTime,
  integrationRunTriggerLabel,
  integrationTargetMeta,
} from '@/features/settings/integrations-model'
import type { IntegrationSummary } from '@/features/settings/types'
import type { ConnectorMutations } from './mutations'

export function IntegrationActivity({
  integration,
  retry,
}: {
  integration: IntegrationSummary
  retry: ConnectorMutations['retry']
}) {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)

  const runItemsQuery = useQuery(
    integrationRunItemsQueryOptions({
      integrationId: selectedRunId ? integration.id : null,
      runId: selectedRunId,
    }),
  )

  return (
    <div className="grid gap-4 @3xl:grid-cols-2">
      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          {t`Execuções recentes`}
        </h3>
        <ScrollArea className="h-[26rem]">
          <div className="space-y-2 pr-3">
            {integration.recentRuns.length === 0 ? (
              <EmptyState>{t`Nenhuma execução registrada.`}</EmptyState>
            ) : (
              integration.recentRuns.map((run) => {
                const isOpen = selectedRunId === run.id
                const runItems = isOpen ? (runItemsQuery.data?.data ?? []) : []
                const canRetry =
                  run.status !== 'PENDING' && run.status !== 'RUNNING'
                const successCount = run.successCount
                const processedCount = run.processedCount
                const createdAt = formatIntegrationDateTime(run.createdAt)
                const returnedCount =
                  runItemsQuery.data?.summary.returnedCount ?? runItems.length

                return (
                  <div
                    key={run.id}
                    className="rounded-lg bg-card p-3 text-sm ring-1 ring-inset ring-border/70"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-medium">
                          {integrationTargetMeta(run.target).label}
                        </span>
                        <Badge variant="outline" className="font-normal">
                          {integrationRunTriggerLabel(run.trigger)}
                        </Badge>
                        <RunStatusBadge status={run.status} />
                      </div>
                      <div className="flex items-center gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs active:scale-[0.96]"
                          onClick={() =>
                            setSelectedRunId((current) =>
                              current === run.id ? null : run.id,
                            )
                          }
                        >
                          {isOpen ? t`Ocultar` : t`Itens`}
                        </Button>
                        {canRetry ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 px-2 text-xs active:scale-[0.96]"
                            onClick={() => retry.mutate({ runId: run.id })}
                            disabled={retry.isPending}
                          >
                            {retry.isPending
                              ? t`Reprocessando…`
                              : t`Reprocessar`}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      <Trans>
                        <span className="tabular-nums">
                          {successCount}/{processedCount}
                        </span>{' '}
                        itens com sucesso · {createdAt}
                      </Trans>
                    </p>
                    {run.errorSummary ? (
                      <p className="mt-1 text-xs text-destructive-foreground">
                        {run.errorSummary}
                      </p>
                    ) : null}
                    {isOpen ? (
                      <div className="mt-2.5 space-y-2 rounded-md bg-muted/40 p-2.5 ring-1 ring-inset ring-border/60">
                        {runItemsQuery.isLoading ? (
                          <Skeleton className="h-12 w-full" />
                        ) : runItems.length === 0 ? (
                          <p className="text-xs text-muted-foreground">
                            {t`Nenhum item por registro retornado para esta execução.`}
                          </p>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                              <span className="tabular-nums">
                                {plural(returnedCount, {
                                  0: '# itens',
                                  one: '# item',
                                  other: '# itens',
                                })}
                              </span>
                              {Object.entries(
                                runItemsQuery.data?.summary.statusCounts ?? {},
                              ).map(([status, count]) => (
                                <Badge
                                  key={status}
                                  variant="outline"
                                  className="font-normal tabular-nums"
                                >
                                  {status}: {count}
                                </Badge>
                              ))}
                            </div>
                            <div className="space-y-1.5">
                              {runItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="rounded-md bg-background p-2 ring-1 ring-inset ring-border/60"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-medium">
                                      {item.localEntityId}
                                    </span>
                                    <RunItemStatusBadge status={item.status} />
                                  </div>
                                  <RunItemLine item={item} />
                                  {item.lastErrorMessage ? (
                                    <p className="mt-1 text-xs text-destructive-foreground">
                                      {item.lastErrorCode
                                        ? `${item.lastErrorCode}: `
                                        : ''}
                                      {item.lastErrorMessage}
                                    </p>
                                  ) : null}
                                </div>
                              ))}
                            </div>
                          </>
                        )}
                      </div>
                    ) : null}
                  </div>
                )
              })
            )}
          </div>
        </ScrollArea>
      </section>

      <section className="space-y-2">
        <h3 className="text-sm font-semibold text-foreground">
          {t`Eventos recentes`}
        </h3>
        <ScrollArea className="h-[26rem]">
          <div className="space-y-2 pr-3">
            {integration.recentEvents.length === 0 ? (
              <EmptyState>{t`Nenhum evento registrado.`}</EmptyState>
            ) : (
              integration.recentEvents.map((event) => (
                <div
                  key={event.id}
                  className="rounded-lg bg-card p-3 text-sm ring-1 ring-inset ring-border/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{event.event}</span>
                    <StatusBadge
                      tone={
                        event.level === 'error'
                          ? 'critical'
                          : event.level === 'warning'
                            ? 'warning'
                            : 'neutral'
                      }
                      className="font-normal"
                    >
                      {event.level === 'error'
                        ? t`Erro`
                        : event.level === 'warning'
                          ? t`Aviso`
                          : t`Info`}
                    </StatusBadge>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {event.message}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground/80">
                    {formatIntegrationDateTime(event.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </section>
    </div>
  )
}

function RunItemLine({
  item,
}: {
  item: {
    operation: string
    attemptCount: number
    remoteEntityId?: string | null
  }
}) {
  const operation = item.operation
  const attemptCount = item.attemptCount
  const remoteEntityId = item.remoteEntityId
  return (
    <p className="mt-1 text-xs text-muted-foreground">
      <Trans>
        {operation} · tentativa{' '}
        <span className="tabular-nums">{attemptCount}</span>
      </Trans>
      {remoteEntityId ? ` · ${t`remoto ${remoteEntityId}`}` : ''}
    </p>
  )
}

function EmptyState({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-border/70 px-3 py-6 text-center text-sm text-muted-foreground">
      {children}
    </div>
  )
}

function RunStatusBadge({ status }: { status: string }) {
  const known = INTEGRATION_SYNC_STATUS.parse(status)
  return (
    <StatusBadge
      tone={known ? INTEGRATION_SYNC_STATUS.tone(known) : 'neutral'}
      className="font-normal"
    >
      {known ? INTEGRATION_SYNC_STATUS.label(known) : status}
    </StatusBadge>
  )
}

function RunItemStatusBadge({ status }: { status: string }) {
  const known = INTEGRATION_SYNC_ITEM_STATUS.parse(status)
  return (
    <StatusBadge
      tone={known ? INTEGRATION_SYNC_ITEM_STATUS.tone(known) : 'neutral'}
      className="font-normal"
    >
      {known ? INTEGRATION_SYNC_ITEM_STATUS.label(known) : status}
    </StatusBadge>
  )
}
