import {
  CircleCheckIcon,
  ClockIcon,
  CloudSyncIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'

import type { ContaAzulConfigInput } from '@calibra-facil/contracts'
import type { ContaAzulConnectionConfig } from '@calibra-facil/shared'
import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@calibra-facil/ui/accordion'
import {
  buildIntegrationChecklist,
  formatIntegrationDateTime,
  getIntegrationVisibleTargets,
} from '@/features/settings/integrations-model'
import type { IntegrationSummary } from '@/features/settings/types'
import type { ContaAzulScheduleResponse } from '@/features/settings/types'
import type { ConnectorMutations } from './mutations'
import type { ContaAzulMutations } from './conta-azul-mutations'
import {
  type ContaAzulCatalogQuery,
  type ContaAzulCatalogs,
  getFiscalTaxonomyValue,
  updateFiscalTaxonomyValue,
} from './conta-azul-catalogs'
import {
  getContaAzulDomainGroups,
  getContaAzulExportModeOptions,
  getContaAzulBudgetModeOptions,
  getContaAzulFiscalModeOptions,
  getContaAzulProtocolModeOptions,
  getContaAzulScheduleRows,
  getContaAzulSaleTriggerOptions,
} from './conta-azul-constants'
import { Badge } from '@calibra-facil/ui/badge'
import { cn } from '@calibra-facil/ui/utils'
import {
  ContaAzulCatalogSelect,
  ContaAzulOptionSelect,
  ContaAzulTextSetting,
  DomainSwitchRow,
} from './conta-azul-fields'
import { IntegrationTargetList } from './target-list'
import { ChecklistRow, MetricTile, SectionTitle } from './shared'

type ConfigChange = (input: ContaAzulConfigInput) => void

// ── Overview ────────────────────────────────────────────────────────────────

export function ContaAzulOverviewTab({
  config,
  disabled,
  integration,
  mutations,
  scheduleState,
}: {
  config: ContaAzulConnectionConfig
  disabled: boolean
  integration: IntegrationSummary
  mutations: ContaAzulMutations
  scheduleState: {
    data?: ContaAzulScheduleResponse
    isError: boolean
    isLoading: boolean
  }
}) {
  const checklist = buildIntegrationChecklist(integration)
  const remoteDocuments = integration.overview.remoteDocuments

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 @lg:grid-cols-3">
        <MetricTile
          label={t`Token expira`}
          value={formatIntegrationDateTime(config.accessTokenExpiresAt)}
        />
        <MetricTile
          label={t`Docs remotos`}
          value={`${remoteDocuments.availableCount}/${remoteDocuments.totalCount}`}
        />
        <MetricTile
          label="PDF / XML"
          value={`${remoteDocuments.salePdfCount}/${remoteDocuments.fiscalXmlCount}`}
        />
        <MetricTile
          label={t`Conciliação`}
          value={formatIntegrationDateTime(
            config.polling.receivablesLastRemoteUpdatedAt,
          )}
        />
        <MetricTile
          label={t`Último fiscal`}
          value={formatIntegrationDateTime(
            config.polling.invoicesLastRemoteUpdatedAt,
          )}
        />
        <MetricTile
          label={t`Último drift`}
          value={formatIntegrationDateTime(config.polling.driftLastCheckedAt)}
        />
      </div>

      <div className="grid gap-6 @3xl:grid-cols-2">
        <section className="space-y-1">
          <SectionTitle
            title={t`Prontidão`}
            description={t`Checklist de rollout antes de operar em produção.`}
          />
          <div className="mt-2 divide-y divide-border/60">
            {checklist.map((item) => (
              <ChecklistRow
                key={item.label}
                done={item.done}
                label={item.label}
                help={item.help}
              />
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <AutomaticSyncPanel scheduleState={scheduleState} />

          <SectionTitle
            icon={CloudSyncIcon}
            title={t`Reconciliação`}
            description={t`Consultas sob demanda quando não há webhooks ativos.`}
          />
          <div className="flex flex-wrap gap-2">
            <PollButton
              mutation={mutations.pollReceivables}
              label={t`Pagamentos`}
              busyLabel={t`Consultando…`}
              disabled={disabled || !config.enabledTargets.paymentStatusPolling}
            />
            <PollButton
              mutation={mutations.pollPayables}
              label={t`Contas a pagar`}
              busyLabel={t`Consultando…`}
              disabled={disabled || !config.enabledTargets.payables}
            />
            <PollButton
              mutation={mutations.pollFiscal}
              label={t`Fiscal`}
              busyLabel={t`Consultando…`}
              disabled={disabled || !config.enabledTargets.fiscalDocuments}
            />
            <PollButton
              mutation={mutations.pollProtocols}
              label={t`Protocolos`}
              busyLabel={t`Consultando…`}
              disabled={
                disabled ||
                !config.enabledTargets.protocols ||
                config.protocolMode !== 'api_lookup_verified'
              }
            />
            <PollButton
              mutation={mutations.pollDrift}
              label={t`Verificar drift`}
              busyLabel={t`Verificando…`}
              disabled={disabled || !config.enabledTargets.driftChecks}
            />
          </div>
        </section>
      </div>
    </div>
  )
}

function PollButton({
  busyLabel,
  disabled,
  label,
  mutation,
}: {
  busyLabel: string
  disabled: boolean
  label: string
  mutation: { isPending: boolean; mutate: () => void }
}) {
  return (
    <Button
      variant="outline"
      size="sm"
      className="active:scale-[0.96]"
      onClick={() => mutation.mutate()}
      disabled={disabled || mutation.isPending}
    >
      {mutation.isPending ? (
        <Spinner className="mr-1.5 size-4" />
      ) : (
        <CloudSyncIcon className="mr-1.5 size-4" />
      )}
      {mutation.isPending ? busyLabel : label}
    </Button>
  )
}

export function AutomaticSyncPanel({
  scheduleState,
}: {
  scheduleState: {
    data?: ContaAzulScheduleResponse
    isError: boolean
    isLoading: boolean
  }
}) {
  const scheduleData = scheduleState.data
  return (
    <div className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-inset ring-border/70">
      <SectionTitle
        icon={CloudSyncIcon}
        title={t`Sincronização automática`}
        description={t`A integração é consultada em segundo plano porque não há webhooks ativos.`}
      />

      {scheduleState.isLoading ? (
        <ul
          aria-label={t`Sincronização automática`}
          className="grid gap-2 @2xl:grid-cols-2"
        >
          {getContaAzulScheduleRows().map((row) => (
            <li
              key={row.key}
              className="h-28 animate-pulse rounded-lg bg-muted/50"
            />
          ))}
        </ul>
      ) : scheduleState.isError ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar a agenda automática.`}
        </p>
      ) : scheduleData ? (
        <ul
          aria-label={t`Sincronização automática`}
          className="grid gap-2 @2xl:grid-cols-2"
        >
          {getContaAzulScheduleRows().map((row) => (
            <AutomaticSyncRow
              key={row.key}
              label={row.label}
              description={row.description}
              schedule={getScheduleRow(scheduleData, row.key)}
            />
          ))}
        </ul>
      ) : null}
    </div>
  )
}

type AutomaticSyncScheduleKey = ReturnType<
  typeof getContaAzulScheduleRows
>[number]['key']
type AutomaticSyncScheduleRow =
  ContaAzulScheduleResponse[AutomaticSyncScheduleKey]

function getScheduleRow(
  data: ContaAzulScheduleResponse,
  key: AutomaticSyncScheduleKey,
): AutomaticSyncScheduleRow {
  return (
    data[key] ?? {
      enabled: false,
      intervalMinutes: 0,
      lastErrorAt: null,
      lastErrorMessage: null,
      lastSuccessAt: null,
      nextDueAt: null,
    }
  )
}

function AutomaticSyncRow({
  description,
  label,
  schedule,
}: {
  description: string
  label: string
  schedule: AutomaticSyncScheduleRow
}) {
  const state = getAutomaticSyncState(schedule)
  const meta = automaticSyncStateMeta()[state]
  const lastRun = formatScheduleTimestamp(schedule.lastSuccessAt)
  const nextRun = formatScheduleTimestamp(schedule.nextDueAt, true)

  return (
    <li
      className={cn(
        'min-h-28 rounded-lg bg-muted/30 p-3 ring-1 ring-inset ring-border/60',
        !schedule.enabled && 'opacity-70',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium leading-none">{label}</p>
          <p className="text-xs text-pretty text-muted-foreground">
            {description}
          </p>
        </div>
        <Badge
          variant={meta.variant}
          aria-label={`${label}: ${meta.ariaLabel}`}
          className="shrink-0"
        >
          <meta.icon className="size-3" />
          {meta.label}
        </Badge>
      </div>

      <div className="mt-3 space-y-1 text-xs tabular-nums text-muted-foreground">
        <p title={schedule.lastSuccessAt ?? undefined}>
          {t`Última execução: ${lastRun}`}
        </p>
        <p title={schedule.nextDueAt ?? undefined}>
          {t`Próxima execução: ${nextRun}`}
        </p>
        {schedule.lastErrorMessage ? (
          <p
            className="truncate text-destructive-foreground"
            title={schedule.lastErrorMessage}
          >
            {schedule.lastErrorMessage}
          </p>
        ) : null}
      </div>
    </li>
  )
}

type AutomaticSyncState =
  | 'disabled'
  | 'awaiting_first_run'
  | 'healthy'
  | 'failed'
  | 'stuck'

const automaticSyncStateMeta = () =>
  ({
    disabled: {
      ariaLabel: t`desabilitada`,
      icon: ClockIcon,
      label: t`Desabilitado`,
      variant: 'secondary',
    },
    awaiting_first_run: {
      ariaLabel: t`aguardando primeira execução`,
      icon: ClockIcon,
      label: t`Aguardando`,
      variant: 'outline',
    },
    healthy: {
      ariaLabel: t`execução automática saudável`,
      icon: CircleCheckIcon,
      label: t`OK`,
      variant: 'secondary',
    },
    failed: {
      ariaLabel: t`última execução falhou`,
      icon: TriangleAlertIcon,
      label: t`Falhou`,
      variant: 'error',
    },
    stuck: {
      ariaLabel: t`execução automática atrasada`,
      icon: TriangleAlertIcon,
      label: t`Atrasado`,
      variant: 'outline',
    },
  }) as const satisfies Record<
    AutomaticSyncState,
    {
      ariaLabel: string
      icon: LucideIcon
      label: string
      variant: 'secondary' | 'outline' | 'error'
    }
  >

function getAutomaticSyncState(
  schedule: AutomaticSyncScheduleRow,
): AutomaticSyncState {
  if (!schedule.enabled) return 'disabled'
  if (schedule.lastErrorAt && !schedule.lastSuccessAt) return 'failed'
  if (!schedule.lastSuccessAt) return 'awaiting_first_run'
  if (schedule.lastErrorAt && schedule.lastErrorAt > schedule.lastSuccessAt) {
    return 'failed'
  }

  const nextDue = schedule.nextDueAt ? new Date(schedule.nextDueAt) : null
  if (nextDue && Date.now() - nextDue.getTime() > 24 * 60 * 60 * 1000) {
    return 'stuck'
  }

  return 'healthy'
}

function formatScheduleTimestamp(value: string | null, future = false) {
  if (!value) return '—'
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) return '—'

  const diffMs = parsed.getTime() - Date.now()
  const absMinutes = Math.max(1, Math.round(Math.abs(diffMs) / 60_000))
  const unit =
    absMinutes >= 60 ? `${Math.round(absMinutes / 60)} h` : `${absMinutes} min`

  if (future || diffMs > 0) {
    return t`em ~${unit}`
  }

  return t`há ${unit}`
}

// ── Sync ──────────────────────────────────────────────────────────────────

export function ContaAzulSyncTab({
  config,
  integration,
  onConfigChange,
  schedule,
  sync,
}: {
  config: ContaAzulConnectionConfig
  integration: IntegrationSummary
  onConfigChange: ConfigChange
  schedule: ConnectorMutations['schedule']
  sync: ConnectorMutations['sync']
}) {
  // Domain toggles never reuse the broader busy flag (true while any config
  // mutation is in flight): that dimmed every switch at once when one was
  // clicked, which users read as "everything turned off". Each toggle's
  // mutation is independent and the server merges partial enabledTargets onto
  // the current state, so the others stay clickable mid-request.
  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <SectionTitle
          title={t`Pipelines de sincronização`}
          description={t`Cobertura remota, agendamento e disparo manual por alvo.`}
        />
        <IntegrationTargetList
          integration={integration}
          targets={getIntegrationVisibleTargets(integration)}
          sync={sync}
          schedule={schedule}
        />
      </section>

      <section className="space-y-3">
        <SectionTitle
          title={t`Domínios sincronizados`}
          description={t`Ative apenas os domínios necessários para o seu fluxo.`}
        />
        <Accordion
          multiple
          defaultValue={[getContaAzulDomainGroups()[0].title]}
          className="rounded-xl bg-card px-4 ring-1 ring-inset ring-border/70"
        >
          {getContaAzulDomainGroups().map((group) => {
            const enabledCount = group.domains.filter(
              (domain) => config.enabledTargets[domain.key],
            ).length
            return (
              <AccordionItem key={group.title} value={group.title}>
                <AccordionTrigger>
                  <span className="flex items-center gap-2.5">
                    <group.icon className="size-4 text-muted-foreground" />
                    <span className="font-medium">{group.title}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {enabledCount}/{group.domains.length}
                    </span>
                  </span>
                </AccordionTrigger>
                <AccordionContent>
                  <div className="grid gap-2 @lg:grid-cols-2 @5xl:grid-cols-3">
                    {group.domains.map((domain) => (
                      <DomainSwitchRow
                        key={domain.key}
                        label={domain.label}
                        description={domain.description}
                        checked={config.enabledTargets[domain.key]}
                        onCheckedChange={(checked) =>
                          onConfigChange({
                            enabledTargets: { [domain.key]: checked },
                          })
                        }
                      />
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            )
          })}
        </Accordion>
      </section>
    </div>
  )
}

// ── Defaults ────────────────────────────────────────────────────────────────

export function ContaAzulDefaultsTab({
  catalogs,
  config,
  disabled,
  onConfigChange,
}: {
  catalogs: ContaAzulCatalogs
  config: ContaAzulConnectionConfig
  disabled: boolean
  onConfigChange: ConfigChange
}) {
  const taxonomy = config.defaultFiscalTaxonomy

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <SectionTitle
          title={t`Comportamento de exportação`}
          description={t`Como vendas, orçamentos, fiscal e protocolos são tratados.`}
        />
        <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
          <ContaAzulOptionSelect
            label={t`Modo de exportação`}
            value={config.exportMode}
            options={getContaAzulExportModeOptions()}
            disabled={disabled}
            onChange={(value) => onConfigChange({ exportMode: value })}
          />
          <ContaAzulOptionSelect
            label={t`Modo de orçamento`}
            value={config.budgetMode}
            options={getContaAzulBudgetModeOptions()}
            disabled={disabled}
            onChange={(value) => onConfigChange({ budgetMode: value })}
          />
          <ContaAzulOptionSelect
            label={t`Gatilho de venda`}
            value={config.saleTrigger}
            options={getContaAzulSaleTriggerOptions()}
            disabled={disabled}
            onChange={(value) => onConfigChange({ saleTrigger: value })}
          />
          <ContaAzulOptionSelect
            label={t`Modo fiscal`}
            value={config.fiscalMode}
            options={getContaAzulFiscalModeOptions()}
            disabled={disabled}
            onChange={(value) => onConfigChange({ fiscalMode: value })}
          />
          <ContaAzulOptionSelect
            label={t`Modo de protocolos`}
            value={config.protocolMode}
            options={getContaAzulProtocolModeOptions()}
            disabled={disabled}
            onChange={(value) => onConfigChange({ protocolMode: value })}
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle
          title={t`Referências padrão`}
          description={t`Valores aplicados quando um registro não traz a referência própria.`}
        />
        <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
          <CatalogField
            label={t`Conta financeira`}
            query={catalogs.accounts}
            value={config.defaultFinancialAccountId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar contas`}
            placeholder={t`Conta usada para baixas e recebíveis.`}
            onChange={(value) =>
              onConfigChange({ defaultFinancialAccountId: value })
            }
          />
          <CatalogField
            label={t`Categoria`}
            query={catalogs.categories}
            value={config.defaultCategoryId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar categorias`}
            placeholder={t`Categoria financeira padrão de receita.`}
            onChange={(value) => onConfigChange({ defaultCategoryId: value })}
          />
          <CatalogField
            label={t`Categoria de despesa`}
            query={catalogs.categories}
            value={config.defaultExpenseCategoryId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar categorias`}
            placeholder={t`Categoria padrão para contas a pagar.`}
            onChange={(value) =>
              onConfigChange({ defaultExpenseCategoryId: value })
            }
          />
          <CatalogField
            label={t`Centro de custo`}
            query={catalogs.costCenters}
            value={config.defaultCostCenterId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar centros`}
            placeholder={t`Centro de custo aplicado por padrão.`}
            onChange={(value) => onConfigChange({ defaultCostCenterId: value })}
          />
          <CatalogField
            label={t`Categoria DRE`}
            query={catalogs.dreCategories}
            value={config.defaultDreCategoryId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar categorias DRE`}
            placeholder={t`Classificação gerencial padrão.`}
            onChange={(value) =>
              onConfigChange({ defaultDreCategoryId: value })
            }
          />
          <CatalogField
            label={t`Vendedor`}
            query={catalogs.sellers}
            value={config.defaultSellerId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar vendedores`}
            placeholder={t`Responsável comercial padrão.`}
            onChange={(value) => onConfigChange({ defaultSellerId: value })}
          />
          <CatalogField
            label={t`Categoria de produto`}
            query={catalogs.productCategories}
            value={config.defaultProductCategoryId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar categorias de produto`}
            placeholder={t`Categoria padrão de produtos.`}
            onChange={(value) =>
              onConfigChange({ defaultProductCategoryId: value })
            }
          />
          <CatalogField
            label={t`Categoria de serviço`}
            query={catalogs.services}
            value={config.defaultServiceCategoryId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar serviços`}
            placeholder={t`Referência de serviço padrão.`}
            onChange={(value) =>
              onConfigChange({ defaultServiceCategoryId: value })
            }
          />
          <CatalogField
            label={t`Unidade de medida`}
            query={catalogs.productUnits}
            value={config.defaultUnitOfMeasureId}
            disabled={disabled}
            errorLabel={t`Falha ao carregar unidades`}
            placeholder={t`Unidade padrão de produtos.`}
            onChange={(value) =>
              onConfigChange({ defaultUnitOfMeasureId: value })
            }
          />
          <ContaAzulTextSetting
            label={t`Método de pagamento`}
            value={config.defaultPaymentMethodId}
            disabled={disabled}
            placeholder={t`Valor oficial da Conta Azul, ex.: PIX.`}
            onChange={(value) =>
              onConfigChange({ defaultPaymentMethodId: value })
            }
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle
          title={t`Taxonomia fiscal padrão`}
          description={t`Aplicada a produtos sem classificação fiscal própria.`}
        />
        <div className="grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-3">
          <CatalogField
            label="NCM"
            query={catalogs.productNcm}
            value={getFiscalTaxonomyValue(taxonomy, 'ncmId')}
            disabled={disabled}
            errorLabel={t`Falha ao carregar NCM`}
            placeholder={t`Classificação NCM padrão.`}
            onChange={(value) =>
              onConfigChange({
                defaultFiscalTaxonomy: updateFiscalTaxonomyValue(
                  taxonomy,
                  'ncmId',
                  value,
                ),
              })
            }
          />
          <CatalogField
            label="CEST"
            query={catalogs.productCest}
            value={getFiscalTaxonomyValue(taxonomy, 'cestId')}
            disabled={disabled}
            errorLabel={t`Falha ao carregar CEST`}
            placeholder={t`Classificação CEST padrão.`}
            onChange={(value) =>
              onConfigChange({
                defaultFiscalTaxonomy: updateFiscalTaxonomyValue(
                  taxonomy,
                  'cestId',
                  value,
                ),
              })
            }
          />
          <ContaAzulTextSetting
            label={t`Origem fiscal`}
            value={getFiscalTaxonomyValue(taxonomy, 'origem')}
            disabled={disabled}
            placeholder={t`Valor oficial aceito no cadastro fiscal.`}
            onChange={(value) =>
              onConfigChange({
                defaultFiscalTaxonomy: updateFiscalTaxonomyValue(
                  taxonomy,
                  'origem',
                  value,
                ),
              })
            }
          />
          <ContaAzulTextSetting
            label={t`Tipo de produto fiscal`}
            value={getFiscalTaxonomyValue(taxonomy, 'tipoProduto')}
            disabled={disabled}
            placeholder={t`Valor oficial aceito no cadastro fiscal.`}
            onChange={(value) =>
              onConfigChange({
                defaultFiscalTaxonomy: updateFiscalTaxonomyValue(
                  taxonomy,
                  'tipoProduto',
                  value,
                ),
              })
            }
          />
        </div>
      </section>
    </div>
  )
}

function CatalogField({
  disabled,
  errorLabel,
  label,
  onChange,
  placeholder,
  query,
  value,
}: {
  disabled: boolean
  errorLabel: string
  label: string
  onChange: (value: string | null) => void
  placeholder: string
  query: ContaAzulCatalogQuery
  value: string | null
}) {
  return (
    <ContaAzulCatalogSelect
      label={label}
      value={value}
      items={query.data?.items ?? []}
      isLoading={query.isLoading}
      disabled={disabled || query.isError}
      placeholder={query.isError ? errorLabel : placeholder}
      onChange={onChange}
    />
  )
}
