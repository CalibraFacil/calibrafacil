import { clientRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ActivationStepId } from '@calibra-facil/client-runtime'
import { OnboardingStepHint } from '@/features/onboarding/step-hint'
import {
  Alert02Icon,
  Building02Icon,
  PlusSignIcon,
  UserGroupIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { formatNumber } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import {
  CUSTOMERS_LIST_LIMIT,
  useCustomersListData,
} from '@/features/customers/queries'
import {
  type Client,
  PortalBadge,
  clientsColumns,
} from '@/features/customers/components/columns'

export function ClientsPage({
  onboardingStep,
}: {
  /** Set when the laboratory arrived here from the activation checklist. */
  onboardingStep?: ActivationStepId
} = {}) {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  // The box follows the keys; the list request follows the committed (URL)
  // value, which trails the last key by the debounce.
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useCustomersListData({
      activeOrganizationId,
      enabled: !isContextSwitching,
      page: urlPage,
      limit: CUSTOMERS_LIST_LIMIT,
      search,
    })

  const openClient = (client: Client) =>
    navigate({
      to: '/dashboard/clients/$id',
      params: { id: clientRouteId(client) },
    })

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: CUSTOMERS_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const hasSearch = search !== ''
  const customersEmpty = !error && !hasSearch && !isLoading && total === 0

  return (
    <PageContainer>
      <OnboardingStepHint step={onboardingStep} expected="customer" />
      <PageHeader
        title="Clientes"
        description={
          total > 0 && !hasSearch
            ? undefined
            : 'As empresas que enviam instrumentos para calibração.'
        }
        meta={
          total > 0 && !hasSearch
            ? [
                {
                  label: `${formatNumber(total)} ${total === 1 ? 'cliente' : 'clientes'}`,
                },
              ]
            : undefined
        }
        actions={[
          {
            label: 'Grupos',
            icon: UserGroupIcon,
            render: <Link to="/dashboard/clients/groups" />,
          },
        ]}
        primaryAction={
          <Button
            render={<Link to="/dashboard/clients/new" />}
            data-tour="customers-new"
          >
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo cliente
          </Button>
        }
      />

      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os clientes.</AlertTitle>
          <AlertDescription>
            {error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : customersEmpty ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={Building02Icon}
            title="Nenhum cliente ainda"
            description="Cadastre o primeiro cliente para registrar seus instrumentos, abrir calibrações e dar acesso ao portal."
            actions={
              <Button render={<Link to="/dashboard/clients/new" />}>
                <HugeiconsIcon icon={PlusSignIcon} />
                Novo cliente
              </Button>
            }
          />
        </div>
      ) : (
        <ListFrame stickyHeader>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder="Buscar por nome, CNPJ ou e-mail…"
              className="sm:w-80"
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasSearch ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={Building02Icon}
                title="Nenhum resultado"
                description="Nenhum cliente corresponde à busca."
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      searchBox.reset()
                      void setSearch('')
                      void setPage(1)
                    }}
                  >
                    Limpar busca
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={clientsColumns}
                  data={rows}
                  isLoading={isLoading}
                  itemName="clientes"
                  onRowClick={openClient}
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label="Clientes">
                    {rows.map((client) => (
                      <StackedRow
                        key={client.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/clients/$id"
                            params={{ id: clientRouteId(client) }}
                            {...props}
                          />
                        )}
                        icon={Building02Icon}
                        title={client.name}
                        subtitle={client.tradeName ?? client.email}
                        badge={
                          <PortalBadge
                            linked={Boolean(client.authOrganizationId)}
                          />
                        }
                        facts={[client.taxId, client.groupName]}
                      />
                    ))}
                  </StackedRows>
                )}
              </div>
            </>
          )}

          {total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={CUSTOMERS_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel="clientes"
                label="Paginação de clientes"
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </PageContainer>
  )
}
