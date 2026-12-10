import { useState } from 'react'
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { calibraApi } from '@/utils/api'
import { Link } from '@tanstack/react-router'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field } from '@calibra-facil/ui/field'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { formatInstant } from '@calibra-facil/shared/format'
import { integrationKeys } from '@/features/settings/keys'

import {
  RowList,
  SettingsEmpty,
  SettingsPage,
  SettingsRow,
} from '../settings-page'

function driftQueueQueryOptions() {
  return queryOptions({
    queryKey: integrationKeys.drift,
    queryFn: () => calibraApi.integrations.listDrift({}),
  })
}

interface AcknowledgeDialogProps {
  open: boolean
  linkId: string | null
  onClose: () => void
}

function AcknowledgeDialog({ open, linkId, onClose }: AcknowledgeDialogProps) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const trimmed = reason.trim()
  const disabled = trimmed.length === 0 || linkId === null

  const mutation = useMutation({
    mutationFn: () => {
      if (linkId === null) throw new Error('Drift inválido')
      return calibraApi.integrations.acknowledgeDrift({
        params: { linkId },
        body: { reason: trimmed },
      })
    },
    onSuccess: () => {
      toast.success('Divergência marcada como resolvida')
      queryClient.invalidateQueries({ queryKey: integrationKeys.drift })
      setReason('')
      onClose()
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : 'Falha ao marcar como resolvido',
      )
    },
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && mutation.isPending) return
        if (!next) {
          setReason('')
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Marcar divergência como resolvida</DialogTitle>
          <DialogDescription>
            Use quando a divergência foi tratada fora do CalibraFácil e não deve
            mais aparecer na fila. O registro local e o remoto não são
            alterados; o motivo fica na trilha de auditoria.
          </DialogDescription>
        </DialogHeader>
        <div>
          <Field label="Motivo (obrigatório)">
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              disabled={mutation.isPending}
              placeholder="Ex.: cliente migrou para outro CNPJ — registro remoto será descartado"
              data-testid="drift-ack-reason"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => {
              setReason('')
              onClose()
            }}
            disabled={mutation.isPending}
          >
            Cancelar
          </Button>
          <Button
            variant="default"
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={disabled}
            data-testid="drift-ack-submit"
          >
            Marcar resolvido
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function IntegrationDriftQueuePage() {
  const { data, isLoading, error, refetch } = useQuery(driftQueueQueryOptions())
  const [ackLinkId, setAckLinkId] = useState<string | null>(null)

  const rows = data?.data ?? []

  return (
    <SettingsPage
      title="Divergências da integração financeira"
      description="Registros locais sem correspondente remoto: o objeto local, o provedor onde o remoto deveria existir e a última verificação. Marque como resolvido quando a divergência tiver sido tratada fora do sistema."
      back={{
        label: 'Integrações',
        render: <Link to="/dashboard/settings/integrations" />,
      }}
      meta={
        !isLoading && !error
          ? [
              {
                tone: rows.length > 0 ? 'warning' : 'ok',
                label:
                  rows.length === 0
                    ? 'Nenhuma pendente'
                    : `${rows.length} ${rows.length === 1 ? 'pendente' : 'pendentes'}`,
              },
            ]
          : undefined
      }
    >
      {isLoading && (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      )}

      {error && (
        <Alert variant="error">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            Não foi possível carregar a fila de divergências.
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !error && rows.length === 0 && (
        <SettingsEmpty
          icon={CheckmarkCircle02Icon}
          title="Tudo em ordem"
          description="Nenhuma divergência pendente."
        />
      )}

      {rows.length > 0 && (
        <RowList aria-label="Divergências pendentes">
          {rows.map((row) => {
            const checkedAt = formatInstant(row.driftCheckedAt, 'date-time')
            const lastSyncedAt = formatInstant(row.lastSyncedAt, 'date-time')
            return (
              <SettingsRow
                key={row.linkId}
                data-testid="drift-row"
                title={<span className="font-mono">{row.localEntityId}</span>}
                badges={
                  <>
                    <Badge variant="outline">{row.targetLabel}</Badge>
                    <StatusBadge tone="critical">Remoto ausente</StatusBadge>
                  </>
                }
                subtitle={
                  <>
                    {row.providerLabel} · última verificação{' '}
                    {checkedAt ?? 'sem registro'} · última sincronização{' '}
                    {lastSyncedAt ?? 'sem registro'}
                  </>
                }
                actions={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAckLinkId(row.linkId)}
                  >
                    Marcar resolvido
                  </Button>
                }
              />
            )
          })}
        </RowList>
      )}

      <AcknowledgeDialog
        open={ackLinkId !== null}
        linkId={ackLinkId}
        onClose={() => setAckLinkId(null)}
      />
    </SettingsPage>
  )
}
