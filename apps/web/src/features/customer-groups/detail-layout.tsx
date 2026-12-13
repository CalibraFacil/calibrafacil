import { plural, t } from '@lingui/core/macro'
import { Link, Outlet, useLocation } from '@tanstack/react-router'
import { BuildingIcon } from 'lucide-react'

import { useCustomerGroupDetailData } from '@/features/customer-groups/queries'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'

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
            label: t`Grupos`,
            render: <Link to="/dashboard/clients/groups" />,
          }}
          title={t`Grupo não encontrado`}
        />
        <Alert variant="error">
          <AlertTitle>{t`Este grupo não existe ou foi removido.`}</AlertTitle>
        </Alert>
      </PageContainer>
    )
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Grupos de clientes`,
          render: <Link to="/dashboard/clients/groups" />,
        }}
        media={
          <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-primary">
            <BuildingIcon className="size-5" />
          </span>
        }
        title={group.name}
        meta={[
          {
            label: plural(branches.length, {
              0: '0 unidades',
              one: '# unidade',
              other: '# unidades',
            }),
          },
          ...(overdue > 0
            ? [
                {
                  tone: 'critical' as const,
                  label: plural(overdue, {
                    0: '0 instrumentos vencidos',
                    one: '# instrumento vencido',
                    other: '# instrumentos vencidos',
                  }),
                },
              ]
            : []),
          ...(dueSoon > 0
            ? [
                {
                  tone: 'warning' as const,
                  label: t`${dueSoon} a vencer em 30 dias`,
                },
              ]
            : []),
        ]}
        tabs={
          <PageTabs
            value={activeTab}
            aria-label={t`Seções do grupo`}
            items={[
              {
                value: 'overview',
                label: t`Visão geral`,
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
                label: t`Unidades`,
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
                label: t`Gestor`,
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
