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
import { CircleCheckIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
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
      if (linkId === null) throw new Error(t`Drift inválido`)
      return calibraApi.integrations.acknowledgeDrift({
        params: { linkId },
        body: { reason: trimmed },
      })
    },
    onSuccess: () => {
      toast.success(t`Divergência marcada como resolvida`)
      queryClient.invalidateQueries({ queryKey: integrationKeys.drift })
      setReason('')
      onClose()
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : t`Falha ao marcar como resolvido`,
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
          <DialogTitle>{t`Marcar divergência como resolvida`}</DialogTitle>
          <DialogDescription>
            {t`Use quando a divergência foi tratada fora do CalibraFácil e não deve mais aparecer na fila. O registro local e o remoto não são alterados; o motivo fica na trilha de auditoria.`}
          </DialogDescription>
        </DialogHeader>
        <div>
          <Field label={t`Motivo (obrigatório)`}>
            <Textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={4}
              disabled={mutation.isPending}
              placeholder={t`Ex.: cliente migrou para outro CNPJ — registro remoto será descartado`}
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
            {t`Cancelar`}
          </Button>
          <Button
            variant="default"
            onClick={() => mutation.mutate()}
            loading={mutation.isPending}
            disabled={disabled}
            data-testid="drift-ack-submit"
          >
            {t`Marcar resolvido`}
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
      title={t`Divergências da integração financeira`}
      description={t`Registros locais sem correspondente remoto: o objeto local, o provedor onde o remoto deveria existir e a última verificação. Marque como resolvido quando a divergência tiver sido tratada fora do sistema.`}
      back={{
        label: t`Integrações`,
        render: <Link to="/dashboard/settings/integrations" />,
      }}
      meta={
        !isLoading && !error
          ? [
              {
                tone: rows.length > 0 ? 'warning' : 'ok',
                label:
                  rows.length === 0
                    ? t`Nenhuma pendente`
                    : plural(
                        { pendingCount: rows.length },
                        {
                          0: '0 pendentes',
                          one: '# pendente',
                          other: '# pendentes',
                        },
                      ),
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
            {t`Não foi possível carregar a fila de divergências.`}
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !error && rows.length === 0 && (
        <SettingsEmpty
          icon={CircleCheckIcon}
          title={t`Tudo em ordem`}
          description={t`Nenhuma divergência pendente.`}
        />
      )}

      {rows.length > 0 && (
        <RowList aria-label={t`Divergências pendentes`}>
          {rows.map((row) => {
            const checkedAt = formatInstant(row.driftCheckedAt, 'date-time')
            const lastSyncedAt = formatInstant(row.lastSyncedAt, 'date-time')
            const providerLabel = row.providerLabel
            const checkedLabel = checkedAt ?? t`sem registro`
            const syncedLabel = lastSyncedAt ?? t`sem registro`
            return (
              <SettingsRow
                key={row.linkId}
                data-testid="drift-row"
                title={<span className="font-mono">{row.localEntityId}</span>}
                badges={
                  <>
                    <Badge variant="outline">{row.targetLabel}</Badge>
                    <StatusBadge tone="critical">{t`Remoto ausente`}</StatusBadge>
                  </>
                }
                subtitle={
                  <>
                    {t`${providerLabel} · última verificação ${checkedLabel} · última sincronização ${syncedLabel}`}
                  </>
                }
                actions={
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setAckLinkId(row.linkId)}
                  >
                    {t`Marcar resolvido`}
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
