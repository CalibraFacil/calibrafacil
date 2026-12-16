import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  BadgeCheckIcon,
  ChevronDownIcon,
  CloudDownloadIcon,
  EllipsisIcon,
  ExternalLinkIcon,
  KeyRoundIcon,
  LogOutIcon,
  PlugIcon,
  RefreshCwIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import {
  INTEGRATION_STATUS,
  type ContaAzulConnectionConfig,
} from '@calibra-facil/shared'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { calibraApi } from '@/utils/api'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Button } from '@calibra-facil/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import {
  Menu,
  MenuPopup,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@calibra-facil/ui/tabs'
import {
  formatIntegrationDateTime,
  getSharedIntegrationWarnings,
  integrationReadinessBadgeVariant,
} from '@/features/settings/integrations-model'
import { contaAzulAppQueryOptions } from '@/features/settings/queries'
import type { IntegrationSummary } from '@/features/settings/types'
import {
  ContaAzulAppDialog,
  ContaAzulAppSetup,
  ContaAzulAppStatus,
} from './conta-azul-app-setup'
import { contaAzulOAuthErrorMessage } from './conta-azul-app-form'
import { useContaAzulCatalogs } from './conta-azul-catalogs'
import { useContaAzulMutations } from './conta-azul-mutations'
import { useConnectorMutations } from './mutations'
import {
  getContaAzulCapabilities,
  getContaAzulCapabilityChips,
} from './conta-azul-constants'
import {
  ContaAzulDefaultsTab,
  ContaAzulOverviewTab,
  ContaAzulSyncTab,
} from './conta-azul-tabs'
import { IntegrationActivity } from './activity'
import { ContaAzulLogo, LiveDot } from './shared'
import { integrationKeys } from '@/features/settings/keys'
import { ConnectUnitField, IntegrationScopeBar } from './unit-scope'
import {
  findScopeConflict,
  scopeConflictMessage,
  type UnitOption,
} from './unit-scope-model'
import { IntegrationFailureNote } from './failure-note'

function getContaAzulConfig(
  integration: IntegrationSummary,
): ContaAzulConnectionConfig | null {
  const config = integration.connection.config
  if (!config || !('provider' in config) || config.provider !== 'conta_azul') {
    return null
  }
  return config
}

export function ContaAzulCard({
  addingAnother = false,
  integration,
  integrations = [],
  onRefresh,
  oauthError = null,
  units = [],
}: {
  addingAnother?: boolean
  integration: IntegrationSummary | null
  integrations?: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  oauthError?: { reason: string | null } | null
  units?: readonly UnitOption[]
}) {
  return (
    <div className="space-y-3">
      {oauthError ? (
        <Alert variant="error">
          <AlertDescription className="text-pretty">
            {contaAzulOAuthErrorMessage(oauthError.reason)}
          </AlertDescription>
        </Alert>
      ) : null}
      <ContaAzulCardBody
        addingAnother={addingAnother}
        integration={integration}
        integrations={integrations}
        onRefresh={onRefresh}
        units={units}
      />
    </div>
  )
}

function ContaAzulCardBody({
  addingAnother,
  integration,
  integrations,
  onRefresh,
  units,
}: {
  addingAnother: boolean
  integration: IntegrationSummary | null
  integrations: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  units: readonly UnitOption[]
}) {
  if (!integration) {
    return (
      <ContaAzulConnect
        addingAnother={addingAnother}
        integrations={integrations}
        onRefresh={onRefresh}
        units={units}
      />
    )
  }

  const config = getContaAzulConfig(integration)
  if (!config) {
    return (
      <section className="flex flex-col gap-4 rounded-xl border bg-card p-5 @lg:flex-row @lg:items-center @lg:justify-between">
        <div className="flex items-center gap-3">
          <ContaAzulLogo />
          <div className="space-y-1">
            <p className="font-semibold text-sm">{t`Conta Azul`}</p>
            <p className="max-w-md text-pretty text-muted-foreground text-xs">
              {t`A conexão OAuth perdeu a configuração nativa. Reconecte a conta para restaurar pessoas, financeiro e fiscal.`}
            </p>
          </div>
        </div>
        <ContaAzulConnect
          compact
          initialUnitId={integration.unitId}
          integrations={integrations}
          onRefresh={onRefresh}
          units={units}
        />
      </section>
    )
  }

  return (
    <ContaAzulPanel
      config={config}
      integration={integration}
      onRefresh={onRefresh}
      units={units}
    />
  )
}

function ContaAzulConnect({
  addingAnother = false,
  compact,
  initialUnitId = null,
  integrations,
  onRefresh,
  units,
}: {
  addingAnother?: boolean
  compact?: boolean
  initialUnitId?: number | null
  integrations: readonly IntegrationSummary[]
  onRefresh: () => Promise<void>
  units: readonly UnitOption[]
}) {
  const [unitId, setUnitId] = useState<number | null>(initialUnitId)
  const conflict = findScopeConflict(
    integrations.filter(
      (other) => other.provider !== 'conta_azul' || other.unitId !== unitId,
    ),
    unitId,
    null,
  )
  const appQuery = useQuery(contaAzulAppQueryOptions())
  const oauthMutation = useMutation({
    mutationFn: async () =>
      calibraApi.integrations.startContaAzulOAuth({
        body: { returnTo: '/dashboard/settings/integrations', unitId },
      }),
    onSuccess: (data) => {
      window.location.assign(data.authorizationUrl)
    },
    onError: (error) => {
      toast.error(
        error instanceof Error
          ? error.message
          : t`Falha ao iniciar conexão Conta Azul`,
      )
    },
  })

  const connectButton = (
    <Button
      onClick={() => oauthMutation.mutate()}
      loading={oauthMutation.isPending}
      disabled={conflict !== null}
    >
      <ExternalLinkIcon />
      {t`Conectar Conta Azul`}
    </Button>
  )

  if (compact) {
    return connectButton
  }

  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b px-5 py-5">
        <div className="flex flex-col items-start gap-3 @lg:flex-row @lg:items-center @lg:gap-3.5">
          <ContaAzulLogo />
          <div className="space-y-1">
            <h2 className="font-semibold text-base tracking-tight">
              {addingAnother ? t`Outra conta Conta Azul` : t`Conta Azul`}
            </h2>
            <p className="max-w-md text-pretty text-muted-foreground text-sm">
              {t`Conexão OAuth para pessoas, catálogo, comercial, financeiro, fiscal, documentos e reconciliação, sem middleware HTTP.`}
            </p>
          </div>
        </div>
        <StatusBadge tone="neutral">{t`Não conectada`}</StatusBadge>
      </div>

      <div className="space-y-5 px-5 py-5">
        <ConnectUnitField units={units} value={unitId} onChange={setUnitId} />
        {conflict ? (
          <Alert>
            <AlertDescription className="text-pretty">
              {scopeConflictMessage(conflict)}
            </AlertDescription>
          </Alert>
        ) : null}
        <div className="grid grid-cols-2 gap-2.5 @lg:grid-cols-3">
          {getContaAzulCapabilities().map((capability) => (
            <div
              key={capability.label}
              className="flex items-start gap-2.5 rounded-lg bg-muted/40 p-3 ring-1 ring-inset ring-border/60"
            >
              <capability.icon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
              />
              <div className="min-w-0">
                <p className="font-medium text-xs leading-none">
                  {capability.label}
                </p>
                <p className="mt-1 text-pretty text-muted-foreground text-xs">
                  {capability.value}
                </p>
              </div>
            </div>
          ))}
        </div>

        {appQuery.isPending ? (
          <Skeleton className="h-9 w-48" />
        ) : appQuery.data?.source === null ? (
          <ContaAzulAppSetup app={appQuery.data} onChanged={onRefresh} />
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              {connectButton}
              <span className="inline-flex items-center gap-1.5 text-muted-foreground text-xs">
                <BadgeCheckIcon aria-hidden className="size-3.5" />
                {t`OAuth 2.0 oficial`}
              </span>
            </div>
            {appQuery.data ? (
              <ContaAzulAppStatus app={appQuery.data} onChanged={onRefresh} />
            ) : null}
          </div>
        )}
      </div>
    </section>
  )
}

function ContaAzulPanel({
  config,
  integration,
  onRefresh,
  units,
}: {
  config: ContaAzulConnectionConfig
  integration: IntegrationSummary
  onRefresh: () => Promise<void>
  units: readonly UnitOption[]
}) {
  const queryClient = useQueryClient()
  const [appDialogOpen, setAppDialogOpen] = useState(false)
  const appQuery = useQuery({
    ...contaAzulAppQueryOptions(),
    enabled: appDialogOpen,
  })
  const catalogs = useContaAzulCatalogs({
    integrationId: integration.id,
    enabled: true,
  })

  const refreshCatalogs = async () => {
    await queryClient.invalidateQueries({
      queryKey: integrationKeys.catalogsOf(integration.id),
    })
  }

  const connector = useConnectorMutations({
    integrationId: integration.id,
    onRefresh,
  })
  const native = useContaAzulMutations({
    integrationId: integration.id,
    onRefresh,
    refreshCatalogs,
  })
  const scheduleQuery = useQuery({
    queryKey: integrationKeys.schedule(integration.id),
    queryFn: () =>
      calibraApi.integrations.getContaAzulSchedule({
        params: { id: integration.id },
      }),
    enabled: integration.status === 'ACTIVE',
  })

  const isBusy =
    connector.validate.isPending ||
    connector.toggle.isPending ||
    native.config.isPending ||
    native.pollReceivables.isPending ||
    native.pollPayables.isPending ||
    native.pollFiscal.isPending ||
    native.pollProtocols.isPending ||
    native.pollDrift.isPending ||
    native.refreshToken.isPending ||
    native.disconnect.isPending
  const disabled = isBusy

  const readiness = integration.overview.readiness.readinessStatus
  const sharedWarnings = getSharedIntegrationWarnings(integration)
  const capabilityChips = getContaAzulCapabilityChips(
    integration.overview.readiness.capabilities,
  )
  const companyName =
    config.connectedCompanyName ?? integration.name ?? 'Conta Azul'
  const tokenExpiresAt = formatIntegrationDateTime(config.accessTokenExpiresAt)

  return (
    <Collapsible defaultOpen>
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="relative px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <CollapsibleTrigger
              render={
                <button
                  type="button"
                  className="group/ca flex items-center gap-3.5 rounded-md text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                  aria-label={t`Mostrar ou ocultar detalhes da Conta Azul`}
                />
              }
            >
              <ContaAzulLogo />
              <div className="space-y-1">
                <span className="block text-base font-semibold tracking-tight text-balance">
                  {companyName}
                </span>
                <span className="block text-xs text-muted-foreground">
                  <Trans>
                    Token válido até{' '}
                    <span className="tabular-nums">{tokenExpiresAt}</span>
                  </Trans>
                </span>
              </div>
            </CollapsibleTrigger>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className="inline-flex items-center gap-2 font-medium text-success-foreground text-xs">
                <LiveDot active />
                {t`Conectada`}
              </span>
              <StatusBadge tone={INTEGRATION_STATUS.tone(integration.status)}>
                {INTEGRATION_STATUS.label(integration.status)}
              </StatusBadge>
              <Badge variant={integrationReadinessBadgeVariant(readiness)}>
                {readiness === 'READY'
                  ? t`Pronta`
                  : readiness === 'DEGRADED'
                    ? t`Com dependências`
                    : t`Não pronta`}
              </Badge>
              <Menu>
                <MenuTrigger
                  render={
                    <Button
                      variant="outline"
                      size="icon"
                      className="size-8 active:scale-[0.96]"
                      aria-label={t`Ações da Conta Azul`}
                    />
                  }
                >
                  <EllipsisIcon className="size-4" />
                </MenuTrigger>
                <MenuPopup align="end" className="w-52">
                  <MenuItem
                    onClick={() => connector.validate.mutate()}
                    disabled={disabled}
                  >
                    <BadgeCheckIcon />
                    {t`Validar conexão`}
                  </MenuItem>
                  <MenuItem
                    onClick={() =>
                      connector.toggle.mutate({
                        enabled: integration.status !== 'ACTIVE',
                      })
                    }
                    disabled={
                      disabled || integration.status === 'ACTION_REQUIRED'
                    }
                  >
                    <PlugIcon />
                    {integration.status === 'ACTIVE' ? t`Desativar` : t`Ativar`}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem
                    onClick={() => native.refreshToken.mutate()}
                    disabled={disabled}
                  >
                    <RefreshCwIcon />
                    {t`Renovar token`}
                  </MenuItem>
                  <MenuItem
                    onClick={() => refreshCatalogs()}
                    disabled={disabled}
                  >
                    <CloudDownloadIcon />
                    {t`Recarregar catálogos`}
                  </MenuItem>
                  <MenuItem onClick={() => setAppDialogOpen(true)}>
                    <KeyRoundIcon />
                    {t`Aplicativo Conta Azul`}
                  </MenuItem>
                  <MenuSeparator />
                  <MenuItem
                    variant="destructive"
                    onClick={() => native.disconnect.mutate()}
                    disabled={disabled}
                  >
                    <LogOutIcon />
                    {t`Desconectar`}
                  </MenuItem>
                </MenuPopup>
              </Menu>
              <ContaAzulAppDialog
                app={appQuery.data}
                connected
                open={appDialogOpen}
                onOpenChange={setAppDialogOpen}
                onChanged={onRefresh}
              />
              <CollapsibleTrigger
                render={
                  <button
                    type="button"
                    className="group/cachev inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-foreground/5 hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 active:scale-[0.96]"
                    aria-label={t`Mostrar ou ocultar detalhes da Conta Azul`}
                  />
                }
              >
                <ChevronDownIcon className="size-4 transition-transform group-aria-expanded/cachev:rotate-180" />
              </CollapsibleTrigger>
            </div>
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

            <div className="grid grid-cols-2 gap-2.5 @3xl:grid-cols-5">
              {capabilityChips.map((capability) => (
                <div
                  key={capability.label}
                  className="flex items-start gap-2.5 rounded-lg bg-muted/40 p-3 ring-1 ring-inset ring-border/60"
                >
                  <capability.icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium leading-none">
                      {capability.label}
                    </p>
                    <p className="mt-1 text-xs text-pretty text-muted-foreground">
                      {capability.value}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Tabs defaultValue="overview" className="gap-5">
              <TabsList className="w-full justify-start overflow-x-auto">
                <TabsTrigger value="overview">{t`Visão geral`}</TabsTrigger>
                <TabsTrigger value="sync">{t`Sincronização`}</TabsTrigger>
                <TabsTrigger value="defaults">{t`Padrões`}</TabsTrigger>
                <TabsTrigger value="activity">{t`Atividade`}</TabsTrigger>
              </TabsList>

              <TabsContent value="overview">
                <ContaAzulOverviewTab
                  config={config}
                  disabled={disabled}
                  integration={integration}
                  mutations={native}
                  scheduleState={scheduleQuery}
                />
              </TabsContent>
              <TabsContent value="sync">
                <ContaAzulSyncTab
                  config={config}
                  integration={integration}
                  onConfigChange={(input) => native.config.mutate(input)}
                  schedule={connector.schedule}
                  sync={connector.sync}
                />
              </TabsContent>
              <TabsContent value="defaults">
                <ContaAzulDefaultsTab
                  catalogs={catalogs}
                  config={config}
                  disabled={disabled}
                  onConfigChange={(input) => native.config.mutate(input)}
                />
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
