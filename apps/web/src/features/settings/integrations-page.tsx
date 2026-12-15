import { i18n } from '@lingui/core'
import { Suspense, lazy, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  Building2Icon,
  ChevronDownIcon,
  ServerIcon,
  UnlinkIcon,
} from 'lucide-react'
import { msg, plural, t } from '@lingui/core/macro'

import { useActiveOrganization, useSession } from '@calibra-facil/auth/client'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useIsLabManager } from '@/hooks/use-current-role'
import { useCountryModuleEnabled } from '@/hooks/use-lab-country'
import { useIntegrationsData } from '@/features/settings/queries'
import type { IntegrationSummary } from '@/features/settings/types'
import { ContaAzulCard } from './integrations/conta-azul-card'
import { OmieCard } from './integrations/omie-card'
import {
  GenericConnectorCard,
  NewGenericConnectorForm,
} from './integrations/generic-connector'
import { SectionTitle } from './integrations/shared'
import { UnitCoverageSection } from './integrations/unit-scope'
import {
  needsUnitScope,
  unitOptionsOf,
  type UnitOption,
} from './integrations/unit-scope-model'
import { integrationKeys } from '@/features/settings/keys'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { SettingsEmpty, SettingsLoadError, SettingsPage } from './settings-page'
import type { AccountingOAuthOutcome } from './integrations/search'

const EInvoiceDeliverySettings = lazy(() =>
  import('./integrations/einvoice-section').then((module) => ({
    default: module.EInvoiceDeliverySettings,
  })),
)

const PAGE_TITLE = msg`Integrações`
const PAGE_DESCRIPTION = msg`Conecte o CalibraFácil ao ERP financeiro (Conta Azul, Omie ou um conector HTTP) para sincronizar pessoas, catálogo, faturamento e fiscal.`
const PAGE_DESCRIPTION_GENERIC = msg`Conecte o CalibraFácil ao ERP financeiro por um conector HTTP para sincronizar pessoas, catálogo e faturamento.`

export function IntegrationsSettingsPage({
  contaAzulOAuthError = null,
  accountingOAuth = null,
}: {
  contaAzulOAuthError?: { reason: string | null } | null
  accountingOAuth?: AccountingOAuthOutcome | null
} = {}) {
  const queryClient = useQueryClient()
  const { isPending: isLoadingSession } = useSession()
  const { isPending: isLoadingOrg } = useActiveOrganization()
  const canManage = useIsLabManager()
  const brazilianErp = useCountryModuleEnabled('brazilianErp')
  const description = i18n._(
    brazilianErp ? PAGE_DESCRIPTION : PAGE_DESCRIPTION_GENERIC,
  )

  const integrationsQuery = useIntegrationsData({ enabled: canManage })

  const refreshIntegrations = async () => {
    await queryClient.invalidateQueries({
      queryKey: integrationKeys.all,
      predicate: (query) => !integrationKeys.isCatalog(query.queryKey),
    })
  }

  if (isLoadingOrg || isLoadingSession) {
    return <IntegrationsSkeleton description={description} />
  }

  if (!canManage) {
    return (
      <SettingsPage title={i18n._(PAGE_TITLE)} description={description}>
        <SettingsEmpty
          title={t`Só administradores globais gerenciam integrações`}
          description={t`Apenas administradores globais podem gerenciar integrações.`}
        />
      </SettingsPage>
    )
  }

  if (integrationsQuery.isError) {
    return (
      <SettingsPage title={i18n._(PAGE_TITLE)} description={description}>
        <SettingsLoadError
          error={integrationsQuery.error}
          what={t`as integrações`}
          onRetry={() => void integrationsQuery.refetch()}
          retrying={integrationsQuery.isRefetching}
        />
      </SettingsPage>
    )
  }

  if (integrationsQuery.isLoading || !integrationsQuery.data) {
    return <IntegrationsSkeleton description={description} />
  }

  const payload = integrationsQuery.data
  const units = unitOptionsOf(payload.units)
  const multiUnit = needsUnitScope(payload.units)
  const contaAzulIntegrations = payload.data.filter(
    (item) => item.provider === 'conta_azul',
  )
  const omieIntegrations = payload.data.filter(
    (item) => item.provider === 'omie',
  )
  const contaAzulIntegration = contaAzulIntegrations[0] ?? null
  const omieIntegration = omieIntegrations[0] ?? null
  const genericIntegrations = payload.data.filter(
    (item) => item.provider === 'generic_http',
  )

  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={description}
      meta={[
        ...(brazilianErp
          ? [
              {
                tone: connectionTone(contaAzulIntegration?.status),
                label: contaAzulIntegration
                  ? t`Conta Azul conectada`
                  : t`Conta Azul não conectada`,
              },
              {
                tone: connectionTone(omieIntegration?.status),
                label: omieIntegration
                  ? t`Omie conectado`
                  : t`Omie não conectado`,
              },
            ]
          : []),
        {
          label: plural(
            { connectors: genericIntegrations.length },
            {
              0: '# conectores HTTP',
              one: '# conector HTTP',
              other: '# conectores HTTP',
            },
          ),
        },
      ]}
      actions={[
        {
          label: t`Divergências`,
          icon: UnlinkIcon,
          render: <Link to="/dashboard/settings/integrations/drift" />,
        },
      ]}
    >
      <UnitCoverageSection units={payload.units} />

      {brazilianErp ? (
        <>
          {contaAzulIntegrations.length === 0 ? (
            <ContaAzulCard
              integration={null}
              integrations={payload.data}
              onRefresh={refreshIntegrations}
              oauthError={contaAzulOAuthError}
              units={units}
            />
          ) : (
            contaAzulIntegrations.map((integration, index) => (
              <ContaAzulCard
                key={integration.id}
                integration={integration}
                integrations={payload.data}
                onRefresh={refreshIntegrations}
                oauthError={index === 0 ? contaAzulOAuthError : null}
                units={units}
              />
            ))
          )}

          {omieIntegrations.length === 0 ? (
            <OmieCard
              integration={null}
              integrations={payload.data}
              onRefresh={refreshIntegrations}
              units={units}
            />
          ) : (
            omieIntegrations.map((integration) => (
              <OmieCard
                key={integration.id}
                integration={integration}
                integrations={payload.data}
                onRefresh={refreshIntegrations}
                units={units}
              />
            ))
          )}

          {multiUnit && (contaAzulIntegration || omieIntegration) ? (
            <AnotherAccountSection
              integrations={payload.data}
              onRefresh={refreshIntegrations}
              units={units}
            />
          ) : null}
        </>
      ) : null}

      <GenericConnectorsSection
        integrations={genericIntegrations}
        allIntegrations={payload.data}
        units={units}
        defaultOpen={
          genericIntegrations.length > 0 ||
          !brazilianErp ||
          (!contaAzulIntegration && !omieIntegration)
        }
        onRefresh={refreshIntegrations}
      />

      <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
        <EInvoiceDeliverySettings oauthOutcome={accountingOAuth} />
      </Suspense>
    </SettingsPage>
  )
}

function AnotherAccountSection({
  integrations,
  onRefresh,
  units,
}: {
  integrations: IntegrationSummary[]
  onRefresh: () => Promise<void>
  units: UnitOption[]
}) {
  const [open, setOpen] = useState(false)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <section className="overflow-hidden rounded-xl border bg-card">
        <CollapsibleTrigger
          render={
            <button
              type="button"
              className="group/another flex w-full items-center justify-between gap-3 px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            />
          }
        >
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Building2Icon aria-hidden className="size-4.5" />
            </span>
            <span className="space-y-0.5">
              <span className="block font-semibold text-sm">
                {t`Conta de ERP para outra unidade`}
              </span>
              <span className="block text-muted-foreground text-xs">
                {t`Para uma unidade com outro CNPJ, conecte a conta Omie ou Conta Azul da empresa dela.`}
              </span>
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded/another:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-4 border-t px-5 py-5">
            <OmieCard
              addingAnother
              integration={null}
              integrations={integrations}
              onRefresh={onRefresh}
              units={units}
            />
            <ContaAzulCard
              addingAnother
              integration={null}
              integrations={integrations}
              onRefresh={onRefresh}
              units={units}
            />
          </div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}

function connectionTone(status: string | undefined): SignalTone {
  return status === 'ACTIVE' ? 'ok' : 'neutral'
}

function GenericConnectorsSection({
  allIntegrations,
  defaultOpen,
  integrations,
  onRefresh,
  units,
}: {
  allIntegrations: IntegrationSummary[]
  defaultOpen: boolean
  integrations: IntegrationSummary[]
  onRefresh: () => Promise<void>
  units: UnitOption[]
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <section className="overflow-hidden rounded-xl border bg-card">
        <CollapsibleTrigger
          render={
            <button
              type="button"
              className="group/generic flex w-full items-center justify-between gap-3 px-5 py-4 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            />
          }
        >
          <span className="flex items-center gap-3">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <ServerIcon aria-hidden className="size-4.5" />
            </span>
            <span className="space-y-0.5">
              <span className="block font-semibold text-sm">
                {t`Conector HTTP genérico`}
              </span>
              <span className="block text-muted-foreground text-xs">
                {t`Para ERPs com middleware HTTP próprio.`}{' '}
                {integrations.length > 0
                  ? plural(
                      { connectors: integrations.length },
                      {
                        0: '0 conectores configurados.',
                        one: '# conector configurado.',
                        other: '# conectores configurados.',
                      },
                    )
                  : t`Nenhum configurado.`}
              </span>
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded/generic:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-6 border-t px-5 py-5">
            <section className="space-y-3">
              <SectionTitle
                title={t`Novo conector`}
                description={t`Configure o endpoint HTTP que receberá os payloads normalizados.`}
              />
              <NewGenericConnectorForm
                integrations={allIntegrations}
                onRefresh={onRefresh}
                units={units}
              />
            </section>

            {integrations.map((integration) => (
              <GenericConnectorCard
                key={integration.id}
                integration={integration}
                onRefresh={onRefresh}
                units={units}
              />
            ))}
          </div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}

function IntegrationsSkeleton({ description }: { description: string }) {
  return (
    <SettingsPage title={i18n._(PAGE_TITLE)} description={description}>
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    </SettingsPage>
  )
}
