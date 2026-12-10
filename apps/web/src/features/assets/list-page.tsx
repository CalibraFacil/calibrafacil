import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { Alert02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { formatNumber } from '@calibra-facil/shared/format'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { assetFamilyIcon } from '@/shared/asset-family-icon'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  type Asset,
  type AssetsTableMeta,
  AssetStatusBadge,
  assetDueLabel,
  assetsColumns,
} from '@/features/assets/components/columns'
import {
  ASSETS_LIST_LIMIT,
  useAssetTypesData,
  useAssetsListData,
  useAssetsStatusCounts,
} from '@/features/assets/queries'
import { formatDate } from '@/features/assets/detail-model'
import { CustomerSearchCombobox } from '@/features/customers/components/customer-search-combobox'
import { AssetsSearchBox } from '@/features/assets/components/assets-search-box'

type StatusTab = 'all' | (typeof ASSET_STATUS.states)[number]

export function AssetsPage() {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...ASSET_STATUS.states, '']).withDefault(''),
  )
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [rawCustomerId, setCustomerIdParam] = useQueryState(
    'customerId',
    parseAsInteger,
  )
  const [rawAssetTypeId, setAssetTypeIdParam] = useQueryState(
    'assetTypeId',
    parseAsInteger,
  )
  // Same rule as the route loader: only a positive id is a filter.
  const customerIdParam =
    rawCustomerId !== null && rawCustomerId > 0 ? rawCustomerId : null
  const assetTypeIdParam =
    rawAssetTypeId !== null && rawAssetTypeId > 0 ? rawAssetTypeId : null
  // The typed text lives in `AssetsSearchBox`; the list and count requests
  // follow the committed (URL) value, which trails the last key by the
  // debounce. A new key drops the draft.
  const [searchBoxKey, setSearchBoxKey] = useState(0)
  const commitSearch = (value: string) => {
    void setSearch(value)
    void setPage(1)
  }

  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const { data: assetTypesData } = useAssetTypesData()

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useAssetsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: ASSETS_LIST_LIMIT,
      search,
      statusFilter,
      customerId: customerIdParam,
      assetTypeId: assetTypeIdParam,
    })

  const tableMeta: AssetsTableMeta = {
    onCustomerClick: (customerId) => {
      setCustomerIdParam(customerId)
      setPage(1)
    },
  }

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  // Only a real answer to the current request: a placeholder carries another
  // query's total.
  const settled = data !== undefined && !isPlaceholderData
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: ASSETS_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const counts = useAssetsStatusCounts({
    activeOrganizationId,
    enabled,
    search,
    customerId: customerIdParam,
    assetTypeId: assetTypeIdParam,
    listStatus: statusFilter,
    listTotal: settled ? total : undefined,
  })
  const hasFilters = Boolean(
    search || statusFilter || customerIdParam || assetTypeIdParam,
  )
  const tab: StatusTab = statusFilter || 'all'
  const fleetEmpty = !error && !hasFilters && !isLoading && total === 0

  const clearFilters = () => {
    setSearchBoxKey((key) => key + 1)
    void setSearch('')
    void setStatusFilter('')
    void setCustomerIdParam(null)
    void setAssetTypeIdParam(null)
    void setPage(1)
  }

  const meta = []
  if (counts.all && !hasFilters) {
    meta.push({
      label: `${formatNumber(counts.all)} ${counts.all === 1 ? 'instrumento' : 'instrumentos'}`,
    })
    if (counts.MAINTENANCE) {
      meta.push({
        label: `${formatNumber(counts.MAINTENANCE)} em manutenção`,
        tone: 'warning' as const,
      })
    }
  }

  const assetTypes = assetTypesData?.data ?? []
  const selectedAssetType = assetTypes.find(
    (type) => type.id === assetTypeIdParam,
  )
  // A stale link can name a type that no longer exists (types are loaded
  // once `assetTypesData` is there): say so instead of showing "Todos".
  const assetTypeRemoved =
    assetTypeIdParam !== null &&
    assetTypesData !== undefined &&
    selectedAssetType === undefined

  return (
    <PageContainer width="wide">
      <PageHeader
        title="Ativos"
        description={
          meta.length === 0
            ? 'Os instrumentos dos clientes sob calibração no laboratório.'
            : undefined
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/assets/new" />}>
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo ativo
          </Button>
        }
      />

      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os ativos.</AlertTitle>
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
      ) : fleetEmpty ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={MeasuringInstrumentIcon}
            title="Nenhum ativo cadastrado"
            description="Cadastre os instrumentos dos seus clientes para abrir calibrações, acompanhar vencimentos e emitir certificados."
            actions={
              <Button render={<Link to="/dashboard/assets/new" />}>
                <HugeiconsIcon icon={PlusSignIcon} />
                Novo ativo
              </Button>
            }
          />
        </div>
      ) : (
        <ListFrame stickyHeader>
          <ListToolbar>
            <AssetsSearchBox
              key={searchBoxKey}
              committed={search}
              onCommit={commitSearch}
            />
            <ListFilterTabs<StatusTab>
              value={tab}
              onValueChange={(next) => {
                setStatusFilter(next === 'all' ? '' : next)
                setPage(1)
              }}
              items={[
                { value: 'all', label: 'Todos', count: counts.all },
                ...ASSET_STATUS.options
                  .map((option) => ({
                    value: option.value,
                    label: option.label,
                    count: counts[option.value],
                  }))
                  // A status nobody is in is noise in the row (and pushes the
                  // type and customer filters onto a second line): keep it
                  // while its count is unknown or it is the selected one.
                  .filter(
                    (item) => item.count !== 0 || item.value === statusFilter,
                  ),
              ]}
            />
            <ListToolbarEnd className="max-sm:w-full max-sm:flex-col max-sm:items-stretch">
              <Select
                value={assetTypeIdParam ? String(assetTypeIdParam) : 'all'}
                onValueChange={(value) => {
                  setAssetTypeIdParam(
                    value && value !== 'all' ? Number(value) : null,
                  )
                  setPage(1)
                }}
              >
                <SelectTrigger
                  size="sm"
                  aria-label="Filtrar por tipo de instrumento"
                  className="sm:w-44"
                >
                  <span className="truncate">
                    {selectedAssetType?.name ??
                      (assetTypeRemoved ? 'Tipo removido' : 'Todos os tipos')}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos os tipos</SelectItem>
                  {assetTypes.map((type) => (
                    <SelectItem key={type.id} value={String(type.id)}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className="sm:w-48">
                <CustomerSearchCombobox
                  value={customerIdParam}
                  onValueChange={(customerId) => {
                    setCustomerIdParam(customerId)
                    setPage(1)
                  }}
                  size="sm"
                  placeholder="Filtrar por cliente…"
                  aria-label="Filtrar por cliente"
                />
              </div>
            </ListToolbarEnd>
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasFilters ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={MeasuringInstrumentIcon}
                title="Nenhum resultado"
                description="Nenhum ativo corresponde à busca ou aos filtros aplicados."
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
                  columns={assetsColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName="ativos"
                  onRowClick={(asset: Asset) =>
                    navigate({
                      to: '/dashboard/assets/$id',
                      params: { id: assetRouteId(asset) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label="Ativos">
                    {rows.map((asset) => {
                      const due = assetDueLabel(asset)
                      return (
                        <StackedRow
                          key={asset.id}
                          link={(props) => (
                            <Link
                              to="/dashboard/assets/$id"
                              params={{ id: assetRouteId(asset) }}
                              {...props}
                            />
                          )}
                          icon={assetFamilyIcon(
                            asset.assetTypeSlug ?? asset.assetTypeName,
                          )}
                          title={asset.name}
                          subtitle={
                            <>
                              <span className="font-mono text-xs">
                                {asset.tag}
                              </span>
                              {' · '}
                              {asset.customerName}
                            </>
                          }
                          facts={[
                            // One signal per row, first in the line so a long
                            // title keeps the whole row width: a status that is
                            // not "Ativo" wins, otherwise the due signal.
                            asset.status !== 'ACTIVE' ? (
                              <AssetStatusBadge
                                key="signal"
                                status={asset.status}
                              />
                            ) : due ? (
                              <StatusBadge key="signal" tone={due.tone}>
                                {due.text}
                              </StatusBadge>
                            ) : null,
                            asset.assetTypeName,
                            asset.nextCalibrationDate ? (
                              <span key="next">
                                Próx. {formatDate(asset.nextCalibrationDate)}
                              </span>
                            ) : null,
                          ]}
                        />
                      )
                    })}
                  </StackedRows>
                )}
              </div>
            </>
          )}

          {total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={ASSETS_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel="ativos"
                label="Paginação de ativos"
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </PageContainer>
  )
}
