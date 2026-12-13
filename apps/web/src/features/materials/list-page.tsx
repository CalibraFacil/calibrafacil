import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { BoxIcon, PlusIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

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
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { formatNumber } from '@calibra-facil/shared/format'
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
  type Material,
  type MaterialsTableMeta,
  MaterialStatusBadge,
  MaterialStock,
  formatMaterialMoney,
  materialsColumns,
} from '@/features/materials/components/columns'
import {
  MATERIALS_LIST_LIMIT,
  useMaterialsListData,
  useMaterialsStatusCounts,
} from '@/features/materials/queries'
import { MATERIALS_LIST_STATUSES } from '@/features/materials/types'
import { materialKeys } from '@/features/materials/keys'

type StatusTab = 'all' | (typeof MATERIALS_LIST_STATUSES)[number]

function materialFacts(material: Material) {
  const price = formatMaterialMoney(material.unitPriceCents, material.currency)
  return [
    t`Preço ${price}`,
    material.controlsStock ? (
      <span key="stock">
        <Trans>
          Estoque <MaterialStock material={material} />
        </Trans>
      </span>
    ) : null,
  ]
}

export function MaterialsListPage() {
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
    parseAsStringLiteral([...MATERIALS_LIST_STATUSES, '']).withDefault(''),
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
  const [toDeactivate, setToDeactivate] = useState<Material | null>(null)

  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const { data, isPlaceholderData, error, refetch } = useMaterialsListData({
    activeOrganizationId,
    enabled,
    page: urlPage,
    limit: MATERIALS_LIST_LIMIT,
    search,
    statusFilter,
  })

  const deactivateMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.materials.deactivate({ params: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialKeys.all })
      toast.success(t`Material desativado com sucesso`)
      setToDeactivate(null)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const reactivateMutation = useMutation({
    mutationFn: (id: number) =>
      calibraApi.materials.update({
        params: { id },
        body: { isActive: true },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialKeys.all })
      toast.success(t`Material reativado com sucesso`)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const tableMeta: MaterialsTableMeta = {
    onDeactivate: setToDeactivate,
    onReactivate: (material) => reactivateMutation.mutate(material.id),
  }

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  // Only a real answer to the current request: a placeholder carries another
  // query's total.
  const settled = data !== undefined && !isPlaceholderData
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: MATERIALS_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const counts = useMaterialsStatusCounts({
    activeOrganizationId,
    enabled,
    search,
    listStatus: statusFilter,
    listTotal: settled ? total : undefined,
  })
  const hasFilters = Boolean(search || statusFilter)
  const tab: StatusTab = statusFilter || 'all'
  const catalogEmpty = !error && !hasFilters && !isLoading && total === 0

  const deactivateName = toDeactivate?.name ?? ''

  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }

  const meta = []
  const catalogCount = counts.all ?? 0
  if (counts.all && !hasFilters) {
    meta.push({
      label: plural(catalogCount, {
        0: '0 itens no catálogo',
        one: '# item no catálogo',
        other: '# itens no catálogo',
      }),
    })
    if (counts.inactive) {
      const inactiveCount = formatNumber(counts.inactive)
      meta.push({ label: t`${inactiveCount} inativos` })
    }
  }

  return (
    <PageContainer>
      <PageHeader
        title={t`Peças e materiais`}
        description={
          meta.length === 0
            ? t`Catálogo de peças e materiais consumidos nas ordens de serviço.`
            : undefined
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/materials/new" />}>
            <PlusIcon />
            {t`Novo material`}
          </Button>
        }
      />

      {catalogEmpty ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={BoxIcon}
            title={t`Nenhuma peça ou material ainda`}
            description={t`Cadastre as peças que o laboratório consome para usá-las nos itens das ordens de serviço, com custo, preço e saldo em estoque.`}
            actions={
              <Button render={<Link to="/dashboard/materials/new" />}>
                <PlusIcon />
                {t`Novo material`}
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
              placeholder={t`Buscar por nome ou código…`}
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
              title={t`Não foi possível carregar os materiais`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isLoading && rows.length === 0 && hasFilters ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={BoxIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum material corresponde à busca ou ao filtro aplicado.`}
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
                  columns={materialsColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName={t`materiais`}
                  onRowClick={(material) =>
                    navigate({
                      to: '/dashboard/materials/$id/edit',
                      params: { id: String(material.id) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label={t`Materiais`}>
                    {rows.map((material) => (
                      <StackedRow
                        key={material.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/materials/$id/edit"
                            params={{ id: String(material.id) }}
                            {...props}
                          />
                        )}
                        icon={BoxIcon}
                        title={material.name}
                        subtitle={material.sku ?? material.description}
                        badge={
                          <MaterialStatusBadge isActive={material.isActive} />
                        }
                        facts={materialFacts(material)}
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
                pageSize={MATERIALS_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel={t`materiais`}
                label={t`Paginação de materiais`}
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
        title={
          toDeactivate
            ? t`Desativar ${deactivateName}?`
            : t`Desativar material?`
        }
        description={t`O material deixa de aparecer ao adicionar itens em novas ordens de serviço. As ordens que já o usam e o histórico continuam intactos, e você pode reativá-lo quando quiser.`}
        confirmLabel={t`Desativar material`}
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
