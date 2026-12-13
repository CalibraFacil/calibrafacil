import { useMutation } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import type {
  IntegrationRunMode,
  IntegrationScheduleFrequency,
} from '@calibra-facil/shared'
import { calibraApi } from '@/utils/api'
import { integrationTargetMeta } from '@/features/settings/integrations-model'
import type { SyncTarget } from '@/features/settings/types'

/**
 * Connector-level mutations shared by the Conta Azul and generic HTTP cards.
 * The integration id is bound once so call sites only pass what varies.
 */
export function useConnectorMutations({
  integrationId,
  onRefresh,
}: {
  integrationId: string
  onRefresh: () => Promise<void>
}) {
  const validate = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.validate({ params: { id: integrationId } }),
    onSuccess: async () => {
      toast.success(t`Conexão validada`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao validar conexão`,
      )
    },
  })

  const toggle = useMutation({
    mutationFn: async ({ enabled }: { enabled: boolean }) =>
      calibraApi.integrations.toggle({
        params: { id: integrationId },
        body: { enabled },
      }),
    onSuccess: async () => {
      toast.success(t`Status da integração atualizado`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao atualizar status`,
      )
    },
  })

  const sync = useMutation({
    mutationFn: async ({ target }: { target: SyncTarget }) =>
      calibraApi.integrations.sync({
        params: { id: integrationId },
        body: { target, limit: 50 },
      }),
    onSuccess: async (data, variables) => {
      const queued =
        data && typeof data === 'object' && 'queued' in data && data.queued
      const targetLabel = integrationTargetMeta(variables.target).label
      toast.success(
        queued
          ? t`${targetLabel} enfileirados`
          : t`${targetLabel} sincronizados`,
      )
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao iniciar sync`,
      )
    },
  })

  const schedule = useMutation({
    mutationFn: async ({
      frequency,
      mode,
      target,
    }: {
      target: SyncTarget
      mode: IntegrationRunMode
      frequency?: IntegrationScheduleFrequency
    }) =>
      calibraApi.integrations.schedule({
        params: { id: integrationId },
        body: { target, mode, frequency },
      }),
    onSuccess: async () => {
      toast.success(t`Agendamento atualizado`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao atualizar agenda`,
      )
    },
  })

  const retry = useMutation({
    mutationFn: async ({ runId }: { runId: string }) =>
      calibraApi.integrations.retryRun({
        params: { id: integrationId, runId },
      }),
    onSuccess: async () => {
      toast.success(t`Reprocessamento disparado`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(
        error instanceof Error ? error.message : t`Falha ao reprocessar sync`,
      )
    },
  })

  return { validate, toggle, sync, schedule, retry }
}

export type ConnectorMutations = ReturnType<typeof useConnectorMutations>
