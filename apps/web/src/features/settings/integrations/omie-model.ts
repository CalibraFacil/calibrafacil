import { t } from '@lingui/core/macro'

import type {
  OmieBillingMode,
  OmieConnectionConfig,
  OmieServiceOrderStage,
} from '@calibra-facil/shared'
import type { IntegrationSummary } from '@/features/settings/types'

/** The Omie config of an integration, or null when it is not Omie's. */
export function getOmieConfig(
  integration: Pick<IntegrationSummary, 'connection'>,
): OmieConnectionConfig | null {
  const config = integration.connection.config
  if (!config || !('provider' in config) || config.provider !== 'omie') {
    return null
  }
  return config
}

export type OmieCredentialsDraft = { appKey: string; appSecret: string }

/**
 * The credentials the connect form sends, or the reason it cannot: both
 * fields, trimmed, without blanks inside (a pasted line break is the usual
 * slip).
 */
export function parseOmieCredentialsDraft(
  draft: OmieCredentialsDraft,
): { ok: true; value: OmieCredentialsDraft } | { ok: false; error: string } {
  const appKey = draft.appKey.trim()
  const appSecret = draft.appSecret.trim()
  if (!appKey || !appSecret) {
    return { ok: false, error: t`Informe a app key e o app secret do Omie.` }
  }
  if (/\s/.test(appKey) || /\s/.test(appSecret)) {
    return {
      ok: false,
      error: t`A app key e o app secret não têm espaços. Copie os dois de novo do Omie.`,
    }
  }
  if (appKey.length < 6 || appSecret.length < 6) {
    return {
      ok: false,
      error: t`App key ou app secret curtos demais. Confira se copiou o valor inteiro.`,
    }
  }
  return { ok: true, value: { appKey, appSecret } }
}

export const omieBillingModeOptions = (): ReadonlyArray<{
  value: OmieBillingMode
  label: string
}> => [
  { value: 'receivable', label: t`Contas a receber (uma por parcela)` },
  {
    value: 'service_order',
    label: t`Ordem de serviço (o Omie fatura e emite a NFS-e)`,
  },
]

export const omieServiceOrderStageOptions = (): ReadonlyArray<{
  value: OmieServiceOrderStage
  label: string
}> => [
  { value: '10', label: t`10 · Primeira etapa` },
  { value: '20', label: t`20 · Segunda etapa` },
  { value: '30', label: t`30 · Terceira etapa` },
  { value: '40', label: t`40 · Quarta etapa` },
  { value: '50', label: t`50 · Faturar (o Omie fatura a OS)` },
]

/** What the lab still has to do before billing flows, in order. */
export function getOmieSetupSteps(
  integration: Pick<IntegrationSummary, 'status' | 'overview'>,
  config: OmieConnectionConfig,
) {
  const coverage = (target: string) =>
    integration.overview.targets.find((item) => item.target === target)
      ?.coverage
  const customers = coverage('customer')
  return [
    {
      key: 'connected',
      done: integration.status === 'ACTIVE',
      label: t`Credenciais aceitas pelo Omie`,
    },
    {
      key: 'category',
      done: Boolean(config.defaultCategoryCode),
      label: t`Categoria de receita padrão escolhida`,
    },
    {
      key: 'customers',
      done: Boolean(customers && customers.unlinkedCount === 0),
      label: t`Clientes sincronizados`,
    },
    {
      key: 'polling',
      done: config.enabledTargets.paymentStatusPolling,
      label: t`Consulta de recebimentos ligada`,
    },
  ]
}
