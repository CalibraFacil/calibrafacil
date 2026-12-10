import { useState } from 'react'
import { serviceRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { HugeiconsIcon } from '@hugeicons/react'
import { Alert02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'

import { calibraApi } from '@/utils/api'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { formatNumber, formatPrice } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { focusListSearch } from '@/shared/page-header-focus'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import {
  type Service,
  type ServicesTableMeta,
  ServiceStatusBadge,
  formatTat,
  servicesColumns,
} from '@/features/services/components/columns'
import {
  SERVICES_LIST_LIMIT,
  useServicesListData,
  useServicesStatusCounts,
} from '@/features/services/queries'
import { SERVICES_LIST_STATUSES } from '@/features/services/types'
import { serviceKeys } from '@/features/services/keys'

type StatusTab = 'all' | (typeof SERVICES_LIST_STATUSES)[number]

export function ServicesListPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...SERVICES_LIST_STATUSES, '']).withDefault(''),
  )
  // The box follows the keys; the list and count requests follow the committed
  // (URL) value, which trails the last key by the debounce.
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const [toDeactivate, setToDeactivate] = useState<Service | null>(null)

  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const { data, isPlaceholderData, error, refetch, isFetching } =
    useServicesListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: SERVICES_LIST_LIMIT,
      search,
      statusFilter,
    })

  const deactivateMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.services.deactivate({ params: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all })
      toast.success('Serviço desativado com sucesso')
      setToDeactivate(null)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const reactivateMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.services.update({
        params: { id },
        body: { isActive: true },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all })
      toast.success('Serviço reativado com sucesso')
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const tableMeta: ServicesTableMeta = {
    onDeactivate: setToDeactivate,
    onReactivate: (service) => reactivateMutation.mutate(service.id),
  }

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  // Only a real answer to the current request: a placeholder carries another
  // query's total.
  const settled = data !== undefined && !isPlaceholderData
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: SERVICES_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const counts = useServicesStatusCounts({
    activeOrganizationId,
    enabled,
    search,
    listStatus: statusFilter,
    listTotal: settled ? total : undefined,
  })
  const hasFilters = Boolean(search || statusFilter)
  const tab: StatusTab = statusFilter || 'all'
  const catalogEmpty = !error && !hasFilters && !isLoading && total === 0

  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }

  const meta = []
  if (counts.all && !hasFilters) {
    meta.push({
      label: `${formatNumber(counts.all)} ${counts.all === 1 ? 'serviço' : 'serviços'} no catálogo`,
    })
    if (counts.inactive) {
      meta.push({ label: `${formatNumber(counts.inactive)} inativos` })
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title="Catálogo de serviços"
        description={
          meta.length === 0
            ? 'Os serviços de calibração que o laboratório oferece, com método, preço e prazo.'
            : undefined
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/services/new" />}>
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo serviço
          </Button>
        }
      />

      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os serviços.</AlertTitle>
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
      ) : catalogEmpty ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={CalibrationIcon}
            title="Nenhum serviço no catálogo"
            description="Cadastre os serviços que o laboratório oferece, ligando cada um a um método e a um tipo de instrumento, para usá-los em orçamentos e ordens de serviço."
            actions={
              <Button render={<Link to="/dashboard/services/new" />}>
                <HugeiconsIcon icon={PlusSignIcon} />
                Novo serviço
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
              placeholder="Buscar por nome…"
            />
            <ListFilterTabs<StatusTab>
              value={tab}
              onValueChange={(next) => {
                void setStatusFilter(next === 'all' ? '' : next)
                void setPage(1)
              }}
              items={[
                { value: 'all', label: 'Todos', count: counts.all },
                { value: 'active', label: 'Ativos', count: counts.active },
                {
                  value: 'inactive',
                  label: 'Inativos',
                  count: counts.inactive,
                },
              ]}
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasFilters ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title="Nenhum resultado"
                description="Nenhum serviço corresponde à busca ou ao filtro aplicado."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={servicesColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName="serviços"
                  onRowClick={(service) =>
                    navigate({
                      to: '/dashboard/services/$id',
                      params: { id: serviceRouteId(service) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label="Serviços">
                    {rows.map((service) => (
                      <StackedRow
                        key={service.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/services/$id"
                            params={{ id: serviceRouteId(service) }}
                            {...props}
                          />
                        )}
                        icon={CalibrationIcon}
                        title={service.name}
                        subtitle={service.methodName ?? 'Sem método vinculado'}
                        badge={
                          <ServiceStatusBadge isActive={service.isActive} />
                        }
                        facts={[
                          formatPrice(service.price, service.currency),
                          formatTat(service.tat),
                          service.assetTypeName,
                        ]}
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
                pageSize={SERVICES_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel="serviços"
                label="Paginação de serviços"
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}

      <ConfirmActionDialog
        open={toDeactivate !== null}
        onOpenChange={(open) => {
          if (!open) setToDeactivate(null)
        }}
        title={`Desativar ${toDeactivate?.name ?? 'serviço'}?`}
        description="O serviço sai do catálogo e deixa de ser oferecido em novas ordens de serviço. O que já foi emitido com ele não muda, e você pode reativá-lo quando quiser."
        confirmLabel="Desativar serviço"
        destructive
        pending={deactivateMutation.isPending}
        finalFocus={focusListSearch}
        onConfirm={() => {
          if (toDeactivate) deactivateMutation.mutate(toDeactivate.id)
        }}
      />
      {urlSync}
    </PageContainer>
  )
}
