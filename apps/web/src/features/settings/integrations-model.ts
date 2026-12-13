import { t } from '@lingui/core/macro'

import {
  INTEGRATION_CANONICAL_FIELDS,
  getDefaultIntegrationMappings,
  normalizeIntegrationBaseUrl,
  type IntegrationDependencyWarning,
  type IntegrationDependencyWarningCode,
  type IntegrationFieldMappingRule,
  type IntegrationMappingFormatter,
  type IntegrationMappingsConfig,
  type IntegrationReadinessSummary,
  type IntegrationScheduleStatus,
  type IntegrationTargetCoverageSummary,
  type IntegrationTargetSyncSummary,
} from '@calibra-facil/shared'

import type {
  IntegrationRun,
  IntegrationSummary,
  SyncTarget,
} from '@/features/settings/types'
import { formatInstant } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'

export const getDefaultIntegrationDraft = () => ({
  name: t`ERP Financeiro`,
  baseUrl: '',
  authToken: '',
  healthPath: '/health',
  customerPath: '/customers',
  serviceOrderPath: '/service-orders',
  billingDocumentPath: '/billing-documents',
})

export type IntegrationMappingDrafts = Record<string, IntegrationMappingsConfig>

type IntegrationTargetMeta = {
  label: string
  description: string
  syncLabel: string
}

export function integrationTargetMeta(
  target: SyncTarget,
): IntegrationTargetMeta {
  const meta: Record<SyncTarget, IntegrationTargetMeta> = {
    catalog_item: {
      label: t`Catálogo`,
      description: t`Produtos e serviços usados em vendas, contratos e OS.`,
      syncLabel: t`Sincronizar catálogo`,
    },
    contract: {
      label: t`Contratos`,
      description: t`Acordos recorrentes com venda/receita gerada no ERP.`,
      syncLabel: t`Sincronizar contratos`,
    },
    customer: {
      label: t`Clientes`,
      description: t`Base mínima para liberar ordens e faturamento.`,
      syncLabel: t`Sincronizar clientes`,
    },
    supplier: {
      label: t`Fornecedores`,
      description: t`Terceiros e laboratórios externos usados nas OS.`,
      syncLabel: t`Sincronizar fornecedores`,
    },
    transporter: {
      label: t`Transportadoras`,
      description: t`Transportadoras registradas no recebimento das OS.`,
      syncLabel: t`Sincronizar transportadoras`,
    },
    service_order: {
      label: t`Ordens de serviço`,
      description: t`Depende de cliente remoto; na Conta Azul exporta venda ou orçamento.`,
      syncLabel: t`Sincronizar OS`,
    },
    billing_document: {
      label: t`Documentos financeiros`,
      description: t`Depende de clientes e ordens já resolvidos no ERP.`,
      syncLabel: t`Sincronizar faturamento`,
    },
    payable: {
      label: t`Contas a pagar`,
      description: t`Custos de terceiros dependem de fornecedor remoto.`,
      syncLabel: t`Sincronizar contas a pagar`,
    },
  }
  return meta[target]
}

const genericHttpTargets = [
  'customer',
  'service_order',
  'billing_document',
] as const satisfies readonly SyncTarget[]

const contaAzulTargets = [
  'catalog_item',
  'contract',
  'customer',
  'supplier',
  'transporter',
  'service_order',
  'billing_document',
  'payable',
] as const satisfies readonly SyncTarget[]

const omieTargets = [
  'customer',
  'catalog_item',
  'billing_document',
] as const satisfies readonly SyncTarget[]

export function getIntegrationVisibleTargets(
  integration: Pick<IntegrationSummary, 'provider'>,
): readonly SyncTarget[] {
  if (integration.provider === 'omie') return omieTargets
  return integration.provider === 'conta_azul'
    ? contaAzulTargets
    : genericHttpTargets
}

export const integrationFormatterOptions = (): Array<{
  value: IntegrationMappingFormatter
  label: string
}> => [
  { value: 'none', label: t`Sem formatação` },
  { value: 'string', label: t`Texto` },
  { value: 'number', label: t`Número` },
  { value: 'boolean', label: t`Booleano` },
  { value: 'upper_case', label: t`Maiúsculas` },
  { value: 'lower_case', label: t`Minúsculas` },
  { value: 'digits_only', label: t`Somente dígitos` },
  { value: 'date_only', label: t`Data` },
  { value: 'iso_datetime', label: t`Data e hora ISO` },
  { value: 'currency_major', label: t`Moeda em unidade` },
]

export function cloneIntegrationMappings(
  mappings: IntegrationMappingsConfig,
): IntegrationMappingsConfig {
  return {
    catalog_item: {
      fields: mappings.catalog_item.fields.map((field) => ({ ...field })),
    },
    contract: {
      fields: mappings.contract.fields.map((field) => ({ ...field })),
    },
    customer: {
      fields: mappings.customer.fields.map((field) => ({ ...field })),
    },
    supplier: {
      fields: mappings.supplier.fields.map((field) => ({ ...field })),
    },
    transporter: {
      fields: mappings.transporter.fields.map((field) => ({ ...field })),
    },
    service_order: {
      fields: mappings.service_order.fields.map((field) => ({ ...field })),
    },
    billing_document: {
      fields: mappings.billing_document.fields.map((field) => ({ ...field })),
    },
    payable: {
      fields: mappings.payable.fields.map((field) => ({ ...field })),
    },
  }
}

export function getIntegrationMappingDraft({
  drafts,
  integration,
}: {
  drafts: IntegrationMappingDrafts
  integration: IntegrationSummary
}) {
  return (
    drafts[integration.id] ??
    cloneIntegrationMappings(
      integration.connection.config?.mappings ??
        getDefaultIntegrationMappings(),
    )
  )
}

export function createEmptyIntegrationMappingRule(
  target: SyncTarget,
): IntegrationFieldMappingRule {
  return {
    id: crypto.randomUUID(),
    destinationField: '',
    enabled: true,
    valueMode: 'source',
    sourceField: INTEGRATION_CANONICAL_FIELDS[target][0] ?? null,
    constantValue: null,
    formatter: 'none',
  }
}

export function appendIntegrationMappingRule(
  mappings: IntegrationMappingsConfig,
  target: SyncTarget,
) {
  return {
    ...mappings,
    [target]: {
      fields: [
        ...mappings[target].fields,
        createEmptyIntegrationMappingRule(target),
      ],
    },
  }
}

export function updateIntegrationMappingRule(
  mappings: IntegrationMappingsConfig,
  target: SyncTarget,
  fieldId: string,
  updates: Partial<IntegrationFieldMappingRule>,
) {
  return {
    ...mappings,
    [target]: {
      fields: mappings[target].fields.map((field) =>
        field.id === fieldId ? { ...field, ...updates } : field,
      ),
    },
  }
}

export function removeIntegrationMappingRule(
  mappings: IntegrationMappingsConfig,
  target: SyncTarget,
  fieldId: string,
) {
  return {
    ...mappings,
    [target]: {
      fields: mappings[target].fields.filter((field) => field.id !== fieldId),
    },
  }
}

export function formatIntegrationPreviewPayload(
  payload: Record<string, unknown>,
) {
  return JSON.stringify(payload, null, 2)
}

export function formatIntegrationDateTime(value: string | null) {
  return formatInstant(value, 'date-time', { empty: t`Ainda não disponível` })
}

export function integrationReadinessBadgeVariant(
  status: IntegrationReadinessSummary['readinessStatus'],
) {
  switch (status) {
    case 'READY':
      return 'default'
    case 'DEGRADED':
      return 'secondary'
    default:
      return 'error'
  }
}

export function integrationCoveragePercentage(
  coverage: IntegrationTargetCoverageSummary,
) {
  if (coverage.localCount === 0) return 0
  return Math.round((coverage.linkedCount / coverage.localCount) * 100)
}

export function integrationScheduleStatusLabel(
  status: IntegrationScheduleStatus,
) {
  switch (status) {
    case 'disabled':
      return t`Desligado`
    case 'manual_only':
      return t`Manual`
    case 'scheduled':
      return t`Agendado`
    case 'due':
      return t`Vencido`
    case 'running':
      return t`Executando`
    case 'blocked':
      return t`Bloqueado`
    case 'failing':
      return t`Falhando`
  }
}

export function integrationRunTriggerLabel(trigger: IntegrationRun['trigger']) {
  switch (trigger) {
    case 'scheduled':
      return t`Agendado`
    case 'retry':
      return t`Reprocessado`
    case 'event':
      return t`Evento`
    default:
      return t`Manual`
  }
}

export function fallbackIntegrationTargetSummary(
  target: SyncTarget,
): IntegrationTargetSyncSummary {
  return {
    target,
    lastRunAt: null,
    lastSuccessfulRunAt: null,
    lastStatus: null,
    lastTrigger: null,
    processedCount: 0,
    successCount: 0,
    errorCount: 0,
    blocked: true,
    warnings: [],
    coverage: {
      target,
      localCount: 0,
      linkedCount: 0,
      unlinkedCount: 0,
    },
    schedule: {
      target,
      mode: 'manual_only',
      frequency: 'daily',
      status: 'manual_only',
      nextScheduledRunAt: null,
      lastScheduledRunAt: null,
    },
    lastRunDurationMs: null,
    consecutiveFailures: 0,
    lastBlockedAt: null,
    hasActiveRun: false,
  }
}

export function getIntegrationTargetSummary(
  integration: IntegrationSummary,
  target: SyncTarget,
) {
  return (
    integration.overview.targets.find((item) => item.target === target) ??
    fallbackIntegrationTargetSummary(target)
  )
}

export function buildIntegrationChecklist(integration: IntegrationSummary) {
  const customerTarget = getIntegrationTargetSummary(integration, 'customer')
  const serviceOrderTarget = getIntegrationTargetSummary(
    integration,
    'service_order',
  )
  const billingTarget = getIntegrationTargetSummary(
    integration,
    'billing_document',
  )

  const validatedAt = formatIntegrationDateTime(integration.lastValidatedAt)
  const linkedCount = customerTarget.coverage.linkedCount
  const localCount = customerTarget.coverage.localCount

  return [
    {
      label: t`Endpoint configurado`,
      done: Boolean(integration.connection.config?.baseUrl),
      help:
        integration.connection.config?.baseUrl ??
        t`Informe a Base URL do conector.`,
    },
    {
      label: t`Conexão validada`,
      done:
        Boolean(integration.lastValidatedAt) &&
        !integration.lastValidationError,
      help: integration.lastValidationError
        ? integration.lastValidationError
        : integration.lastValidatedAt
          ? t`Validada em ${validatedAt}`
          : t`Execute a validação do health endpoint.`,
    },
    {
      label: t`Clientes com vínculo remoto`,
      done:
        customerTarget.coverage.localCount === 0 ||
        customerTarget.coverage.unlinkedCount === 0,
      help: t`${linkedCount}/${localCount} clientes vinculados.`,
    },
    {
      label: t`Ordens liberadas para sync`,
      done: !serviceOrderTarget.blocked,
      help:
        serviceOrderTarget.warnings[0]?.message ??
        t`Ordens podem ser sincronizadas.`,
    },
    {
      label: t`Faturamento liberado`,
      done: !billingTarget.blocked,
      help:
        billingTarget.warnings[0]?.message ??
        t`Documentos financeiros podem ser enviados.`,
    },
  ]
}

export function validateIntegrationBaseUrl(baseUrl: string) {
  if (!baseUrl.trim()) return null

  try {
    normalizeIntegrationBaseUrl(baseUrl)
    return null
  } catch (error) {
    return error instanceof Error
      ? translateUiText(error.message)
      : t`Base URL inválida`
  }
}

/**
 * Global preconditions that the backend tags onto every target (e.g. "validate
 * the connection first"). We surface these once instead of repeating them on
 * each pipeline.
 */
const GLOBAL_INTEGRATION_WARNING_CODES: ReadonlySet<IntegrationDependencyWarningCode> =
  new Set(['VALIDATION_REQUIRED', 'INTEGRATION_DISABLED'])

function isGlobalIntegrationWarning(warning: IntegrationDependencyWarning) {
  return GLOBAL_INTEGRATION_WARNING_CODES.has(warning.code)
}

/** Deduped global warnings for the connection, shown once at the top. */
export function getSharedIntegrationWarnings(
  integration: IntegrationSummary,
): IntegrationDependencyWarning[] {
  const seen = new Set<string>()
  const shared: IntegrationDependencyWarning[] = []
  for (const warning of integration.overview.readiness.dependencyWarnings) {
    if (!isGlobalIntegrationWarning(warning)) continue
    if (seen.has(warning.message)) continue
    seen.add(warning.message)
    shared.push(warning)
  }
  return shared
}

/** Target-specific warnings, excluding the globals surfaced at panel level. */
export function getTargetSpecificWarnings(
  summary: IntegrationTargetSyncSummary,
): IntegrationDependencyWarning[] {
  const seen = new Set<string>()
  const specific: IntegrationDependencyWarning[] = []
  for (const warning of summary.warnings) {
    if (isGlobalIntegrationWarning(warning)) continue
    if (seen.has(warning.message)) continue
    seen.add(warning.message)
    specific.push(warning)
  }
  return specific
}
