import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  BadgeCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleIcon,
  EllipsisIcon,
  KeyRoundIcon,
  LogOutIcon,
  PlugIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import {
  INTEGRATION_STATUS,
  type OmieConnectionConfig,
} from '@calibra-facil/shared'
import type { OmieCatalogKey } from '@calibra-facil/contracts'
import { formatCnpj } from '@calibra-facil/shared/cnpj'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@calibra-facil/ui/tabs'
import { cn } from '@calibra-facil/ui/utils'
import { calibraApi } from '@/utils/api'
import {
  formatIntegrationDateTime,
  getIntegrationVisibleTargets,
  getSharedIntegrationWarnings,
  integrationReadinessBadgeVariant,
} from '@/features/settings/integrations-model'
import { integrationKeys } from '@/features/settings/keys'
import type { IntegrationSummary } from '@/features/settings/types'
import { IntegrationActivity } from './activity'
import {
  ContaAzulCatalogSelect,
  ContaAzulOptionSelect,
  ContaAzulTextSetting,
  DomainSwitchRow,
} from './conta-azul-fields'
import { useConnectorMutations } from './mutations'
import {
  getOmieConfig,
  getOmieSetupSteps,
  omieBillingModeOptions,
  omieServiceOrderStageOptions,
  parseOmieCredentialsDraft,
} from './omie-model'
import { useOmieConnectMutation, useOmieMutations } from './omie-mutations'
import { LiveDot, OmieLogo, SectionTitle } from './shared'
import { IntegrationTargetList } from './target-list'
import { ConnectUnitField, IntegrationScopeBar } from './unit-scope'
import {
  findScopeConflict,
  scopeConflictMessage,
  type UnitOption,
} from './unit-scope-model'
import { IntegrationFailureNote } from './failure-note'

export function OmieCard({
  addingAnother = false,
  integration,
  integrations = [],
  onRefresh,
  units = [],
}: {
  addingAnother?: boolean
  integration: IntegrationSummary | null
  integrations?: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  units?: readonly UnitOption[]
}) {
  const config = integration ? getOmieConfig(integration) : null
  if (!integration || !config) {
    return (
      <OmieConnect
        addingAnother={addingAnother}
        initialUnitId={integration?.unitId ?? null}
        integrations={integrations}
        onRefresh={onRefresh}
        reconnecting={Boolean(integration)}
        units={units}
      />
    )
  }
  return (
    <OmiePanel
      config={config}
      integration={integration}
      onRefresh={onRefresh}
      units={units}
    />
  )
}

function OmieCredentialsForm({
  disabled = false,
  onDone,
  submitLabel,
  unitId,
}: {
  disabled?: boolean
  onDone: () => Promise<void> | void
  submitLabel: string
  unitId: number | null
}) {
  const [draft, setDraft] = useState({ appKey: '', appSecret: '' })
  const [error, setError] = useState<string | null>(null)
  const connect = useOmieConnectMutation({
    onConnected: async () => {
      setDraft({ appKey: '', appSecret: '' })
      await onDone()
    },
  })

  const submit = () => {
    const parsed = parseOmieCredentialsDraft(draft)
    if (!parsed.ok) {
      setError(parsed.error)
      return
    }
    setError(null)
    connect.mutate({ ...parsed.value, unitId })
  }

  return (
    <FieldGroup className="grid gap-4 @2xl:grid-cols-2">
      <Field>
        <FieldLabel>{t`App key`}</FieldLabel>
        <Input
          autoComplete="off"
          spellCheck={false}
          value={draft.appKey}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              appKey: event.target.value,
            }))
          }
        />
      </Field>
      <Field>
        <FieldLabel>{t`App secret`}</FieldLabel>
        <Input
          type="password"
          autoComplete="off"
          spellCheck={false}
          value={draft.appSecret}
          onChange={(event) =>
            setDraft((current) => ({
              ...current,
              appSecret: event.target.value,
            }))
          }
        />
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-3 @2xl:col-span-2">
        <FieldDescription>
          {t`No Omie: developer.omie.com.br → Meus aplicativos → o aplicativo da sua empresa. O CalibraFácil testa as credenciais antes de salvar.`}
        </FieldDescription>
        <Button
          onClick={submit}
          loading={connect.isPending}
          disabled={disabled}
        >
          <PlugIcon />
          {submitLabel}
        </Button>
      </div>
      {error ? (
        <FieldError className="@2xl:col-span-2">{error}</FieldError>
      ) : null}
    </FieldGroup>
  )
}

function OmieConnect({
  addingAnother,
  initialUnitId,
  integrations,
  onRefresh,
  reconnecting,
  units,
}: {
  addingAnother: boolean
  initialUnitId: number | null
  integrations: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  reconnecting: boolean
  units: readonly UnitOption[]
}) {
  const [unitId, setUnitId] = useState<number | null>(initialUnitId)
  const conflict = findScopeConflict(
    integrations.filter(
      (other) => other.provider !== 'omie' || other.unitId !== unitId,
    ),
    unitId,
    null,
  )
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-5">
        <div className="flex flex-col items-start gap-3 @lg:flex-row @lg:items-center @lg:gap-3.5">
          <OmieLogo />
          <div className="space-y-1">
            <h2 className="font-semibold text-base tracking-tight">
              {addingAnother ? t`Outra conta Omie` : t`Omie`}
            </h2>
            <p className="max-w-md text-pretty text-muted-foreground text-sm">
              {t`Clientes, serviços e faturamento vão para o Omie (contas a receber ou ordem de serviço); a baixa dos recebimentos volta sozinha.`}
            </p>
          </div>
        </div>
        <StatusBadge tone="neutral">
          {reconnecting ? t`Desconectado` : t`Não conectado`}
        </StatusBadge>
      </div>
      <div className="space-y-4 px-5 py-5">
        <ConnectUnitField units={units} value={unitId} onChange={setUnitId} />
        {conflict ? (
          <Alert>
            <AlertDescription className="text-pretty">
              {scopeConflictMessage(conflict)}
            </AlertDescription>
          </Alert>
        ) : null}
        <OmieCredentialsForm
          disabled={conflict !== null}
          onDone={onRefresh}
          submitLabel={t`Conectar Omie`}
          unitId={unitId}
        />
      </div>
    </section>
  )
}

function useOmieCatalog(
  integrationId: string,
  catalog: OmieCatalogKey,
  enabled: boolean,
) {
  return useQuery({
    queryKey: integrationKeys.omieCatalog(integrationId, catalog),
    queryFn: () =>
      calibraApi.integrations.listOmieCatalog({
        params: { id: integrationId, catalog },
      }),
    enabled,
    staleTime: 5 * 60_000,
  })
}

function OmiePanel({
  config,
  integration,
  onRefresh,
  units,
}: {
  config: OmieConnectionConfig
  integration: IntegrationSummary
  onRefresh: () => Promise<void>
  units: readonly UnitOption[]
}) {
  const [credentialsOpen, setCredentialsOpen] = useState(false)
  const connector = useConnectorMutations({
    integrationId: integration.id,
    onRefresh,
  })
  const omie = useOmieMutations({ integrationId: integration.id, onRefresh })
  const active = integration.status === 'ACTIVE'
  const categories = useOmieCatalog(integration.id, 'categories', active)
  const accounts = useOmieCatalog(integration.id, 'accounts', active)

  const disabled =
    connector.validate.isPending ||
    connector.toggle.isPending ||
    omie.config.isPending ||
    omie.poll.isPending ||
    omie.disconnect.isPending
  const readiness = integration.overview.readiness.readinessStatus
  const sharedWarnings = getSharedIntegrationWarnings(integration)
  const companyName = config.connectedCompanyName ?? integration.name
  const lastPolled = formatIntegrationDateTime(
    config.polling.receivablesLastPolledOn,
  )

  return (
    <Collapsible defaultOpen>
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 py-5">
          <CollapsibleTrigger
            render={
              <button
                type="button"
                className="flex items-center gap-3.5 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                aria-label={t`Mostrar ou ocultar detalhes do Omie`}
              />
            }
          >
            <OmieLogo />
            <div className="space-y-1">
              <span className="block text-balance font-semibold text-base tracking-tight">
                {companyName}
              </span>
              {config.connectedCompanyCnpj ? (
                <span className="block text-muted-foreground text-xs tabular-nums">
                  {t`CNPJ ${formatCnpj(config.connectedCompanyCnpj)}`}
                </span>
              ) : null}
              <span className="block text-muted-foreground text-xs">
                {config.appKeyLast4 ? (
                  <Trans>
                    App key terminada em{' '}
                    <span className="font-mono tabular-nums">
                      {config.appKeyLast4}
                    </span>
                  </Trans>
                ) : (
                  t`Omie`
                )}
              </span>
            </div>
          </CollapsibleTrigger>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <span className="inline-flex items-center gap-2 font-medium text-xs">
              <LiveDot active={active} />
              {active ? t`Conectado` : t`Inativo`}
            </span>
            <StatusBadge tone={INTEGRATION_STATUS.tone(integration.status)}>
              {INTEGRATION_STATUS.label(integration.status)}
            </StatusBadge>
            <Badge variant={integrationReadinessBadgeVariant(readiness)}>
              {readiness === 'READY'
                ? t`Pronto`
                : readiness === 'DEGRADED'
                  ? t`Com dependências`
                  : t`Não pronto`}
            </Badge>
            <Menu>
              <MenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-8 active:scale-[0.96]"
                    aria-label={t`Ações do Omie`}
                  />
                }
              >
                <EllipsisIcon className="size-4" />
              </MenuTrigger>
              <MenuPopup align="end" className="w-56">
                <MenuItem
                  onClick={() => connector.validate.mutate()}
                  disabled={disabled}
                >
                  <BadgeCheckIcon />
                  {t`Testar conexão`}
                </MenuItem>
                <MenuItem
                  onClick={() => connector.toggle.mutate({ enabled: !active })}
                  disabled={
                    disabled || integration.status === 'ACTION_REQUIRED'
                  }
                >
                  <PlugIcon />
                  {active ? t`Desativar` : t`Ativar`}
                </MenuItem>
                <MenuItem onClick={() => setCredentialsOpen((open) => !open)}>
                  <KeyRoundIcon />
                  {t`Trocar app key e secret`}
                </MenuItem>
                <MenuSeparator />
                <MenuItem
                  variant="destructive"
                  onClick={() => omie.disconnect.mutate()}
                  disabled={disabled}
                >
                  <LogOutIcon />
                  {t`Desconectar`}
                </MenuItem>
              </MenuPopup>
            </Menu>
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  className="group/omiechev inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.96]"
                  aria-label={t`Mostrar ou ocultar detalhes do Omie`}
                />
              }
            >
              <ChevronDownIcon className="size-4 transition-transform group-aria-expanded/omiechev:rotate-180" />
            </CollapsibleTrigger>
          </div>
        </div>

        <IntegrationScopeBar
          integration={integration}
          onRefresh={onRefresh}
          units={units}
        />

        <CollapsibleContent>
          <div className="space-y-5 border-t px-5 py-5">
            {integration.lastValidationFailure ? (
              <Alert variant="error">
                <AlertDescription>
                  <IntegrationFailureNote
                    failure={integration.lastValidationFailure}
                    tone="inherit"
                  />
                </AlertDescription>
              </Alert>
            ) : null}

            {credentialsOpen || integration.status === 'ACTION_REQUIRED' ? (
              <section className="space-y-3 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60">
                <SectionTitle
                  title={t`Novas credenciais`}
                  description={t`Cole a app key e o app secret atuais do aplicativo no Omie. Credenciais de outra empresa apagam os vínculos antigos.`}
                />
                <OmieCredentialsForm
                  unitId={integration.unitId}
                  submitLabel={t`Salvar e testar`}
                  onDone={async () => {
                    setCredentialsOpen(false)
                    await onRefresh()
                  }}
                />
              </section>
            ) : null}

            {sharedWarnings.length > 0 ? (
              <Alert>
                <AlertDescription>
                  <div className="space-y-1">
                    {sharedWarnings.map((warning) => (
                      <p key={`${warning.target}:${warning.code}`}>
                        {warning.message}
                      </p>
                    ))}
                  </div>
                </AlertDescription>
              </Alert>
            ) : null}

            <Tabs defaultValue="overview" className="gap-5">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="overview">{t`Visão geral`}</TabsTrigger>
                <TabsTrigger value="sync">{t`Sincronização`}</TabsTrigger>
                <TabsTrigger value="defaults">
                  {t({ message: 'Padrões', context: 'default item' })}
                </TabsTrigger>
                <TabsTrigger value="activity">{t`Atividade`}</TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <div className="space-y-5">
                  <section className="space-y-3">
                    <SectionTitle
                      title={t`Para o faturamento fluir`}
                      description={t`O que falta antes de os documentos irem ao Omie.`}
                    />
                    <ul className="grid gap-2 @lg:grid-cols-2">
                      {getOmieSetupSteps(integration, config).map((step) => (
                        <li
                          key={step.key}
                          className="flex items-center gap-2.5 rounded-lg bg-muted/40 px-3 py-2.5 text-sm ring-1 ring-inset ring-border/60"
                        >
                          {step.done ? (
                            <CheckIcon
                              aria-hidden
                              className="size-4 shrink-0 text-success-foreground"
                            />
                          ) : (
                            <CircleIcon
                              aria-hidden
                              className="size-4 shrink-0 text-muted-foreground"
                            />
                          )}
                          <span
                            className={cn(
                              step.done
                                ? 'text-muted-foreground'
                                : 'font-medium',
                            )}
                          >
                            {step.label}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                  <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-4 ring-1 ring-inset ring-border/60">
                    <div className="space-y-1">
                      <p className="font-medium text-sm">{t`Recebimentos`}</p>
                      <p className="text-pretty text-muted-foreground text-xs">
                        {config.enabledTargets.paymentStatusPolling
                          ? t`Consultados a cada 30 minutos. Última consulta completa: ${lastPolled}.`
                          : t`A consulta automática está desligada.`}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      onClick={() => omie.poll.mutate()}
                      loading={omie.poll.isPending}
                      disabled={
                        disabled ||
                        !active ||
                        !config.enabledTargets.paymentStatusPolling
                      }
                    >
                      <RefreshCwIcon />
                      {t`Consultar agora`}
                    </Button>
                  </section>
                </div>
              </TabsContent>

              <TabsContent value="sync">
                <div className="space-y-6">
                  <section className="space-y-3">
                    <SectionTitle
                      title={t`Pipelines de sincronização`}
                      description={t`Cobertura, agendamento e disparo manual por alvo. Só serviços do catálogo vão ao Omie.`}
                    />
                    <IntegrationTargetList
                      integration={integration}
                      targets={getIntegrationVisibleTargets(integration)}
                      sync={connector.sync}
                      schedule={connector.schedule}
                    />
                  </section>
                  <section className="space-y-3">
                    <SectionTitle
                      title={t`Domínios sincronizados`}
                      description={t`Desligue o que o seu fluxo não usa.`}
                    />
                    <div className="grid gap-2 @lg:grid-cols-2">
                      <DomainSwitchRow
                        label={t`Clientes`}
                        description={t`Cadastro de clientes (por CNPJ/CPF e código de integração).`}
                        checked={config.enabledTargets.customers}
                        onCheckedChange={(checked) =>
                          omie.config.mutate({
                            enabledTargets: { customers: checked },
                          })
                        }
                      />
                      <DomainSwitchRow
                        label={t`Serviços`}
                        description={t`Serviços do catálogo, com preço e códigos fiscais.`}
                        checked={config.enabledTargets.services}
                        onCheckedChange={(checked) =>
                          omie.config.mutate({
                            enabledTargets: { services: checked },
                          })
                        }
                      />
                      <DomainSwitchRow
                        label={t`Faturamento`}
                        description={t`Documentos emitidos vão ao Omie no envio ao financeiro.`}
                        checked={config.enabledTargets.billingDocuments}
                        onCheckedChange={(checked) =>
                          omie.config.mutate({
                            enabledTargets: { billingDocuments: checked },
                          })
                        }
                      />
                      <DomainSwitchRow
                        label={t`Recebimentos`}
                        description={t`Baixas e atrasos do Omie atualizam as parcelas daqui.`}
                        checked={config.enabledTargets.paymentStatusPolling}
                        onCheckedChange={(checked) =>
                          omie.config.mutate({
                            enabledTargets: { paymentStatusPolling: checked },
                          })
                        }
                      />
                    </div>
                  </section>
                </div>
              </TabsContent>

              <TabsContent value="defaults">
                <div className="grid gap-4 @2xl:grid-cols-2">
                  <ContaAzulCatalogSelect
                    disabled={disabled || !active}
                    isLoading={categories.isLoading}
                    items={categories.data?.items ?? []}
                    label={t`Categoria de receita`}
                    placeholder={t`Obrigatória: a categoria das contas a receber e das ordens de serviço.`}
                    value={config.defaultCategoryCode}
                    onChange={(value) =>
                      omie.config.mutate({ defaultCategoryCode: value })
                    }
                  />
                  <ContaAzulCatalogSelect
                    disabled={disabled || !active}
                    isLoading={accounts.isLoading}
                    items={accounts.data?.items ?? []}
                    label={t`Conta corrente`}
                    placeholder={t`Opcional: a conta em que os recebimentos caem.`}
                    value={config.defaultAccountId}
                    onChange={(value) =>
                      omie.config.mutate({ defaultAccountId: value })
                    }
                  />
                  <ContaAzulOptionSelect
                    disabled={disabled}
                    label={t`Como o faturamento vai ao Omie`}
                    hint={t`Ordem de serviço: o Omie gera a NFS-e e as contas a receber quando a OS é faturada.`}
                    options={omieBillingModeOptions()}
                    value={config.billingMode}
                    onChange={(value) =>
                      omie.config.mutate({ billingMode: value })
                    }
                  />
                  {config.billingMode === 'service_order' ? (
                    <>
                      <ContaAzulOptionSelect
                        disabled={disabled}
                        label={t`Etapa da ordem de serviço`}
                        hint={t`Na etapa 50 o Omie fatura a OS assim que ela chega.`}
                        options={omieServiceOrderStageOptions()}
                        value={config.serviceOrderStage}
                        onChange={(value) =>
                          omie.config.mutate({ serviceOrderStage: value })
                        }
                      />
                      <ContaAzulTextSetting
                        disabled={disabled}
                        label={t`Código de serviço municipal padrão`}
                        placeholder={t`Para linhas cujo serviço não foi sincronizado.`}
                        value={config.defaultMunicipalServiceCode}
                        onChange={(value) =>
                          omie.config.mutate({
                            defaultMunicipalServiceCode: value,
                          })
                        }
                      />
                      <ContaAzulTextSetting
                        disabled={disabled}
                        label={t`Item da LC 116 padrão`}
                        placeholder={t`Ex.: 14.01. Para linhas cujo serviço não foi sincronizado.`}
                        value={config.defaultLc116Code}
                        onChange={(value) =>
                          omie.config.mutate({ defaultLc116Code: value })
                        }
                      />
                    </>
                  ) : null}
                </div>
              </TabsContent>

              <TabsContent value="activity">
                <IntegrationActivity
                  integration={integration}
                  retry={connector.retry}
                />
              </TabsContent>
            </Tabs>
          </div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}
