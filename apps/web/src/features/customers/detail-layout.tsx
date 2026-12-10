import { Link, Outlet, useLocation } from '@tanstack/react-router'
import {
  Building02Icon,
  Edit02Icon,
  PlusSignIcon,
  UserBlock01Icon,
  UserCheck01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import {
  useCustomerAssetsData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import {
  dueCountPhrase,
  qualificationPresentation,
  summarizeAssetDue,
} from '@/features/customers/due-model'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Button } from '@calibra-facil/ui/button'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'

const TAB_VALUES = [
  'overview',
  'info',
  'users',
  'assets',
  'calibrations',
  'compliance',
] as const

type TabValue = (typeof TAB_VALUES)[number]

function activeTabFor(pathname: string, id: string): TabValue {
  const base = `/dashboard/clients/${id}/`
  return (
    TAB_VALUES.find((value) => pathname.startsWith(`${base}${value}`)) ??
    'overview'
  )
}

type ClientDetailLayoutProps = {
  id: string
}

export function ClientDetailLayout({ id }: ClientDetailLayoutProps) {
  const location = useLocation()
  const { data: customer, isLoading } = useCustomerDetailData(id)
  // Same query as the overview tab (one request, cached): the header keeps
  // what is overdue visible on every tab.
  const { data: assetsData } = useCustomerAssetsData({
    customerId: customer?.id,
    page: 1,
    limit: 100,
    search: '',
  })

  const activeTab = activeTabFor(location.pathname, id)
  const qualification = qualificationPresentation(
    customer?.compliance?.qualificationStatus,
  )
  const due = summarizeAssetDue(
    assetsData?.data ?? [],
    new Date(),
    assetsData?.pagination?.total,
  )

  const tabs = (
    <PageTabs
      value={activeTab}
      aria-label="Seções do cliente"
      items={[
        {
          value: 'overview',
          label: 'Visão geral',
          render: (
            <Link
              to="/dashboard/clients/$id/overview"
              params={{ id }}
              preload="intent"
            />
          ),
        },
        {
          value: 'info',
          label: 'Informações',
          render: (
            <Link
              to="/dashboard/clients/$id/info"
              params={{ id }}
              preload="intent"
            />
          ),
        },
        {
          value: 'users',
          label: 'Portal',
          render: (
            <Link
              to="/dashboard/clients/$id/users"
              params={{ id }}
              preload="intent"
            />
          ),
        },
        {
          value: 'assets',
          label: 'Ativos',
          count: assetsData?.pagination?.total,
          render: (
            <Link
              to="/dashboard/clients/$id/assets"
              params={{ id }}
              preload="intent"
            />
          ),
        },
        {
          value: 'calibrations',
          label: 'Calibrações',
          render: (
            <Link
              to="/dashboard/clients/$id/calibrations"
              params={{ id }}
              preload="intent"
            />
          ),
        },
        {
          value: 'compliance',
          label: 'Conformidade',
          render: (
            <Link
              to="/dashboard/clients/$id/compliance"
              params={{ id }}
              preload="intent"
            />
          ),
        },
      ]}
    />
  )

  if (isLoading) {
    return (
      <PageContainer aria-busy="true">
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        {tabs}
        <Outlet />
      </PageContainer>
    )
  }

  if (!customer) {
    return (
      <PageContainer>
        <PageHeader
          back={{ label: 'Clientes', render: <Link to="/dashboard/clients" /> }}
          title="Cliente não encontrado"
        />
        <Alert variant="error">
          <AlertTitle>
            Este cliente não existe ou você não tem acesso a ele.
          </AlertTitle>
        </Alert>
      </PageContainer>
    )
  }

  const meta: PageMetaItem[] = []
  if (customer.tradeName) meta.push({ label: customer.tradeName })
  if (customer.taxId) {
    meta.push({
      label: <span className="font-mono tabular-nums">{customer.taxId}</span>,
    })
  }
  if (customer.groupName) meta.push({ label: customer.groupName })
  meta.push({
    icon: customer.authOrganizationId ? UserCheck01Icon : UserBlock01Icon,
    label: customer.authOrganizationId
      ? 'Portal vinculado'
      : 'Sem acesso ao portal',
  })
  if (due.overdue > 0) {
    meta.push({
      tone: 'critical',
      label: dueCountPhrase(
        due.overdue,
        due,
        'instrumento vencido',
        'instrumentos vencidos',
      ),
    })
  }
  if (due.dueSoon > 0) {
    meta.push({
      tone: 'warning',
      label: `${dueCountPhrase(due.dueSoon, due, 'a vencer', 'a vencer')} em ${FLEET_DUE_SOON_DAYS} dias`,
    })
  }

  return (
    <PageContainer>
      <PageHeader
        back={{ label: 'Clientes', render: <Link to="/dashboard/clients" /> }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <HugeiconsIcon icon={Building02Icon} className="size-5" />
          </span>
        }
        title={customer.name}
        titleAdornment={
          qualification ? (
            <StatusBadge tone={qualification.tone}>
              {qualification.label}
            </StatusBadge>
          ) : null
        }
        meta={meta}
        actions={[
          {
            label: 'Editar cliente',
            icon: Edit02Icon,
            render: <Link to="/dashboard/clients/$id/info" params={{ id }} />,
          },
        ]}
        primaryAction={
          <Button
            render={
              <Link
                to="/dashboard/assets/new"
                search={{ customerId: customer.id }}
              />
            }
          >
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo ativo
          </Button>
        }
        tabs={tabs}
      />
      <div className="min-w-0">
        <Outlet />
      </div>
    </PageContainer>
  )
}
