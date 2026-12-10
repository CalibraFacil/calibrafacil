import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { Building03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { useCustomerGroupDetailData } from '@/features/customer-groups/queries'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { formatNumber } from '@calibra-facil/shared/format'

const TAB_VALUES = ['overview', 'unidades', 'gestor'] as const
type TabValue = (typeof TAB_VALUES)[number]

function activeTabFor(pathname: string, groupId: number): TabValue {
  const base = `/dashboard/clients/groups/${groupId}/`
  return (
    TAB_VALUES.find((value) => pathname.startsWith(`${base}${value}`)) ??
    'overview'
  )
}

type CustomerGroupDetailLayoutProps = {
  groupId: number
}

export function CustomerGroupDetailLayout({
  groupId,
}: CustomerGroupDetailLayoutProps) {
  const location = useLocation()
  const { data: group, isLoading } = useCustomerGroupDetailData(groupId)
  const activeTab = activeTabFor(location.pathname, groupId)
  const params = { groupId: String(groupId) }

  const branches = group?.branches ?? []
  const overdue = branches.reduce((sum, branch) => sum + branch.overdue, 0)
  const dueSoon = branches.reduce((sum, branch) => sum + branch.dueSoon, 0)

  if (isLoading) {
    return (
      <PageContainer aria-busy="true">
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex flex-col gap-2">
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
        <Skeleton className="h-64 rounded-xl" />
      </PageContainer>
    )
  }

  if (!group) {
    return (
      <PageContainer>
        <PageHeader
          back={{
            label: 'Grupos',
            render: <Link to="/dashboard/clients/groups" />,
          }}
          title="Grupo não encontrado"
        />
        <Alert variant="error">
          <AlertTitle>Este grupo não existe ou foi removido.</AlertTitle>
        </Alert>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Grupos de clientes',
          render: <Link to="/dashboard/clients/groups" />,
        }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <HugeiconsIcon icon={Building03Icon} className="size-5" />
          </span>
        }
        title={group.name}
        meta={[
          {
            label: `${formatNumber(branches.length)} ${branches.length === 1 ? 'unidade' : 'unidades'}`,
          },
          ...(overdue > 0
            ? [
                {
                  tone: 'critical' as const,
                  label: `${formatNumber(overdue)} ${overdue === 1 ? 'instrumento vencido' : 'instrumentos vencidos'}`,
                },
              ]
            : []),
          ...(dueSoon > 0
            ? [
                {
                  tone: 'warning' as const,
                  label: `${formatNumber(dueSoon)} a vencer em 30 dias`,
                },
              ]
            : []),
        ]}
        tabs={
          <PageTabs
            value={activeTab}
            aria-label="Seções do grupo"
            items={[
              {
                value: 'overview',
                label: 'Visão geral',
                render: (
                  <Link
                    to="/dashboard/clients/groups/$groupId/overview"
                    params={params}
                    preload="intent"
                  />
                ),
              },
              {
                value: 'unidades',
                label: 'Unidades',
                count: branches.length,
                render: (
                  <Link
                    to="/dashboard/clients/groups/$groupId/unidades"
                    params={params}
                    preload="intent"
                  />
                ),
              },
              {
                value: 'gestor',
                label: 'Gestor',
                render: (
                  <Link
                    to="/dashboard/clients/groups/$groupId/gestor"
                    params={params}
                    preload="intent"
                  />
                ),
              },
            ]}
          />
        }
      />
      <div className="min-w-0">
        <Outlet />
      </div>
    </PageContainer>
  )
}
