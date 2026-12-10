import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  LockIcon,
  ServerStack01Icon,
  Unlink01Icon,
} from '@hugeicons/core-free-icons'

import { useActiveOrganization, useSession } from '@calibra-facil/auth/client'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useIsLabManager } from '@/hooks/use-current-role'
import { useIntegrationsData } from '@/features/settings/queries'
import type { IntegrationSummary } from '@/features/settings/types'
import { ContaAzulCard } from './integrations/conta-azul-card'
import {
  GenericConnectorCard,
  NewGenericConnectorForm,
} from './integrations/generic-connector'
import { SectionTitle } from './integrations/shared'
import { integrationKeys } from '@/features/settings/keys'
import { SettingsEmpty, SettingsLoadError, SettingsPage } from './settings-page'

const PAGE_TITLE = 'Integrações'
const PAGE_DESCRIPTION =
  'Conecte o CalibraFácil ao ERP financeiro para sincronizar pessoas, catálogo, faturamento e fiscal.'

export function IntegrationsSettingsPage({
  contaAzulOAuthError = null,
}: {
  /** Set when the Conta Azul OAuth callback sent the browser back with an error. */
  contaAzulOAuthError?: { reason: string | null } | null
} = {}) {
  const queryClient = useQueryClient()
  const { isPending: isLoadingSession } = useSession()
  const { isPending: isLoadingOrg } = useActiveOrganization()
  const canManage = useIsLabManager()

  const integrationsQuery = useIntegrationsData({ enabled: canManage })

  const refreshIntegrations = async () => {
    // Refresh integration status/overview after a mutation, but NOT the
    // Conta Azul reference catalogs: those are provider-side data a sync or
    // status change can't affect, and they live under the same ['integrations']
    // prefix. They're refreshed explicitly via refreshCatalogs() on
    // connect/token-refresh/manual, so exclude them here to avoid firing all
    // ~15 catalog requests on every sync.
    await queryClient.invalidateQueries({
      queryKey: integrationKeys.all,
      predicate: (query) => !integrationKeys.isCatalog(query.queryKey),
    })
  }

  if (isLoadingOrg || isLoadingSession) {
    return <IntegrationsSkeleton />
  }

  if (!canManage) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsEmpty
          icon={LockIcon}
          title="Só administradores globais gerenciam integrações"
          description="Apenas administradores globais podem gerenciar integrações."
        />
      </SettingsPage>
    )
  }

  if (integrationsQuery.isError) {
    return (
      <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
        <SettingsLoadError
          error={integrationsQuery.error}
          what="as integrações"
          onRetry={() => void integrationsQuery.refetch()}
          retrying={integrationsQuery.isRefetching}
        />
      </SettingsPage>
    )
  }

  if (integrationsQuery.isLoading || !integrationsQuery.data) {
    return <IntegrationsSkeleton />
  }

  const payload = integrationsQuery.data
  const contaAzulIntegration =
    payload.data.find((item) => item.provider === 'conta_azul') ?? null
  const genericIntegrations = payload.data.filter(
    (item) => item.provider !== 'conta_azul',
  )

  return (
    <SettingsPage
      title={PAGE_TITLE}
      description={PAGE_DESCRIPTION}
      meta={[
        {
          tone: contaAzulIntegration?.status === 'ACTIVE' ? 'ok' : 'neutral',
          label: contaAzulIntegration
            ? 'Conta Azul conectada'
            : 'Conta Azul não conectada',
        },
        {
          label: `${genericIntegrations.length} ${genericIntegrations.length === 1 ? 'conector HTTP' : 'conectores HTTP'}`,
        },
      ]}
      actions={[
        {
          label: 'Divergências',
          icon: Unlink01Icon,
          render: <Link to="/dashboard/settings/integrations/drift" />,
        },
      ]}
    >
      <ContaAzulCard
        integration={contaAzulIntegration}
        onRefresh={refreshIntegrations}
        oauthError={contaAzulOAuthError}
      />

      <GenericConnectorsSection
        integrations={genericIntegrations}
        defaultOpen={genericIntegrations.length > 0 || !contaAzulIntegration}
        onRefresh={refreshIntegrations}
      />
    </SettingsPage>
  )
}

function GenericConnectorsSection({
  defaultOpen,
  integrations,
  onRefresh,
}: {
  defaultOpen: boolean
  integrations: IntegrationSummary[]
  onRefresh: () => Promise<void>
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
              <HugeiconsIcon
                icon={ServerStack01Icon}
                aria-hidden
                className="size-4.5"
              />
            </span>
            <span className="space-y-0.5">
              <span className="block font-semibold text-sm">
                Conector HTTP genérico
              </span>
              <span className="block text-muted-foreground text-xs">
                Para ERPs com middleware HTTP próprio.{' '}
                {integrations.length > 0
                  ? `${integrations.length} ${integrations.length === 1 ? 'conector configurado' : 'conectores configurados'}.`
                  : 'Nenhum configurado.'}
              </span>
            </span>
          </span>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground transition-transform group-aria-expanded/generic:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-6 border-t px-5 py-5">
            <section className="space-y-3">
              <SectionTitle
                title="Novo conector"
                description="Configure o endpoint HTTP que receberá os payloads normalizados."
              />
              <NewGenericConnectorForm onRefresh={onRefresh} />
            </section>

            {integrations.map((integration) => (
              <GenericConnectorCard
                key={integration.id}
                integration={integration}
                onRefresh={onRefresh}
              />
            ))}
          </div>
        </CollapsibleContent>
      </section>
    </Collapsible>
  )
}

function IntegrationsSkeleton() {
  return (
    <SettingsPage title={PAGE_TITLE} description={PAGE_DESCRIPTION}>
      <div className="space-y-4" aria-busy="true">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="h-16 w-full rounded-xl" />
      </div>
    </SettingsPage>
  )
}
