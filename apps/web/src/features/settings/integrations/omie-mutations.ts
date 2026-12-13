import { useMutation } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { toast } from '@calibra-facil/ui/toast-facade'

import type { OmieConfigInput } from '@calibra-facil/contracts'
import { calibraApi } from '@/utils/api'
import type { OmieCredentialsDraft } from './omie-model'

function errorText(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

/** Connect (or replace the credentials of) the lab's Omie. */
export function useOmieConnectMutation({
  onConnected,
}: {
  onConnected: () => Promise<void> | void
}) {
  return useMutation({
    mutationFn: async (body: OmieCredentialsDraft) =>
      calibraApi.integrations.connectOmie({ body }),
    onSuccess: async (data) => {
      toast.success(
        data.companyName
          ? t`Omie conectado: ${data.companyName}`
          : t`Omie conectado`,
      )
      await onConnected()
    },
    onError: (error) => {
      toast.error(errorText(error, t`Falha ao conectar o Omie`))
    },
  })
}

/** Omie operations of a connected integration: defaults, poll, disconnect. */
export function useOmieMutations({
  integrationId,
  onRefresh,
}: {
  integrationId: string
  onRefresh: () => Promise<void>
}) {
  const config = useMutation({
    mutationFn: async (body: OmieConfigInput) =>
      calibraApi.integrations.updateOmieConfig({
        params: { id: integrationId },
        body,
      }),
    onSuccess: async () => {
      toast.success(t`Configuração do Omie salva`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(errorText(error, t`Falha ao salvar configuração do Omie`))
    },
  })

  const poll = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.pollOmie({
        params: { id: integrationId },
        body: { limit: 200 },
      }),
    onSuccess: async (data) => {
      toast.success(
        t`Recebimentos consultados: ${data.updatedCount} de ${data.processedCount} atualizados`,
      )
      await onRefresh()
    },
    onError: (error) => {
      toast.error(errorText(error, t`Falha ao consultar recebimentos do Omie`))
    },
  })

  const disconnect = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.disconnectOmie({
        params: { id: integrationId },
      }),
    onSuccess: async () => {
      toast.success(t`Omie desconectado`)
      await onRefresh()
    },
    onError: (error) => {
      toast.error(errorText(error, t`Falha ao desconectar o Omie`))
    },
  })

  return { config, poll, disconnect }
}
