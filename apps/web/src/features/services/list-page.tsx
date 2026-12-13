import { useMemo, useState } from 'react'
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
import { PlusIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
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
import { ListErrorState } from '@/components/list/list-states'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { formatPrice } from '@calibra-facil/shared/format'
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
  makeServicesColumns,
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
  const columns = useMemo(() => makeServicesColumns(), [])
  const deactivateName = toDeactivate?.name ?? t`serviço`

  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const { data, isPlaceholderData, error, refetch } = useServicesListData({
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
      toast.success(t`Serviço desativado com sucesso`)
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
      toast.success(t`Serviço reativado com sucesso`)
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
  const catalogCount = counts.all ?? 0
  const inactiveCount = counts.inactive ?? 0
  if (counts.all && !hasFilters) {
    meta.push({
      label: plural(catalogCount, {
        0: '0 serviços no catálogo',
        one: '# serviço no catálogo',
        other: '# serviços no catálogo',
      }),
    })
    if (counts.inactive) {
      meta.push({
        label: plural(inactiveCount, {
          0: '0 inativos',
          one: '# inativo',
          other: '# inativos',
        }),
      })
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title={t`Catálogo de serviços`}
        description={
          meta.length === 0
            ? t`Os serviços de calibração que o laboratório oferece, com método, preço e prazo.`
            : undefined
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/services/new" />}>
            <PlusIcon />
            {t`Novo serviço`}
          </Button>
        }
      />

      {catalogEmpty ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={CalibrationIcon}
            title={t`Nenhum serviço no catálogo`}
            description={t`Cadastre os serviços que o laboratório oferece, ligando cada um a um método e a um tipo de instrumento, para usá-los em orçamentos e ordens de serviço.`}
            actions={
              <Button render={<Link to="/dashboard/services/new" />}>
                <PlusIcon />
                {t`Novo serviço`}
              </Button>
            }
          />
        </TableState>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder={t`Buscar por nome…`}
            />
            <ListFilterTabs<StatusTab>
              value={tab}
              onValueChange={(next) => {
                void setStatusFilter(next === 'all' ? '' : next)
                void setPage(1)
              }}
              items={[
                { value: 'all', label: t`Todos`, count: counts.all },
                { value: 'active', label: t`Ativos`, count: counts.active },
                {
                  value: 'inactive',
                  label: t`Inativos`,
                  count: counts.inactive,
                },
              ]}
            />
          </ListToolbar>

          {error ? (
            <ListErrorState
              title={t`Não foi possível carregar os serviços`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isLoading && rows.length === 0 && hasFilters ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum serviço corresponde à busca ou ao filtro aplicado.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={columns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName={t`serviços`}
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
                  <StackedRows label={t`Serviços`}>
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
                        subtitle={service.methodName ?? t`Sem método vinculado`}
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

          {!error && total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={SERVICES_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel={t`serviços`}
                label={t`Paginação de serviços`}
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
        title={t`Desativar ${deactivateName}?`}
        description={t`O serviço sai do catálogo e deixa de ser oferecido em novas ordens de serviço. O que já foi emitido com ele não muda, e você pode reativá-lo quando quiser.`}
        confirmLabel={t`Desativar serviço`}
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
