import { plural, t } from '@lingui/core/macro'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { PlusIcon } from 'lucide-react'
import { useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import {
  MenuGroup,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
} from '@calibra-facil/ui/menu'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { formatNumber } from '@calibra-facil/shared/format'
import { IconTile } from '@/shared/icon-tile'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import {
  FilterChips,
  ListFilterMenu,
  type FilterChip,
} from '@/components/list/list-filters'
import { usePersonalViews } from '@/components/list/use-personal-views'
import { useListPeek } from '@/components/list/use-list-peek'
import { AssetPeek } from '@/features/assets/components/asset-peek'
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
  type AssetsTableMeta,
  AssetStatusBadge,
  assetDueLabel,
  assetsColumns,
} from '@/features/assets/components/columns'
import {
  ASSETS_LIST_LIMIT,
  assetDetailQueryOptions,
  useAssetTypesData,
  useAssetsListData,
  useAssetsStatusCounts,
} from '@/features/assets/queries'
import { formatDate } from '@/features/assets/detail-model'
import { CustomerSearchCombobox } from '@/features/customers/components/customer-search-combobox'
import { AssetsSearchBox } from '@/features/assets/components/assets-search-box'

type StatusTab = 'all' | (typeof ASSET_STATUS.states)[number]

function nextLabel(date: string) {
  return t`Próx. ${date}`
}

export function AssetsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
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

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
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

  const facts: ListFact[] = []
  if (counts.all && !hasFilters) {
    const totalCount = counts.all
    facts.push({
      id: 'total',
      label: plural(totalCount, {
        0: '# instrumentos',
        one: '# instrumento',
        other: '# instrumentos',
      }),
    })
    if (counts.MAINTENANCE) {
      const maintenanceCount = formatNumber(counts.MAINTENANCE)
      facts.push({
        id: 'maintenance',
        label: t`${maintenanceCount} em manutenção`,
        tone: 'warning',
        onSelect: () => {
          setStatusFilter('MAINTENANCE')
          setPage(1)
        },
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
  const filteredCustomerName =
    customerIdParam === null
      ? undefined
      : rows.find((asset) => asset.customerId === customerIdParam)?.customerName

  const personalViews = usePersonalViews({
    listKey: 'assets',
    keys: ['status', 'query', 'customerId', 'assetTypeId'],
    tabKey: 'status',
  })
  const assetTypeMenu = (
    <MenuGroup>
      <MenuGroupLabel>{t`Tipo de instrumento`}</MenuGroupLabel>
      <MenuRadioGroup
        value={assetTypeIdParam ? String(assetTypeIdParam) : 'all'}
        onValueChange={(value) => {
          setAssetTypeIdParam(
            typeof value === 'string' && value !== 'all' ? Number(value) : null,
          )
          setPage(1)
        }}
      >
        <MenuRadioItem value="all">{t`Todos os tipos`}</MenuRadioItem>
        {assetTypes.map((type) => (
          <MenuRadioItem key={type.id} value={String(type.id)}>
            {type.name}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </MenuGroup>
  )
  const chips: FilterChip[] = []
  if (assetTypeIdParam !== null) {
    const label =
      selectedAssetType?.name ?? (assetTypeRemoved ? t`Tipo removido` : t`Tipo`)
    chips.push({
      id: 'type',
      label: t`Tipo: ${label}`,
      text: t`Tipo: ${label}`,
      onRemove: () => {
        setAssetTypeIdParam(null)
        setPage(1)
      },
    })
  }
  if (customerIdParam !== null) {
    const label = filteredCustomerName ?? t`cliente selecionado`
    chips.push({
      id: 'customer',
      label: t`Cliente: ${label}`,
      text: t`Cliente: ${label}`,
      onRemove: () => {
        setCustomerIdParam(null)
        setPage(1)
      },
    })
  }

  const views: SavedView<StatusTab>[] = [
    { value: 'all', label: t`Todos`, count: counts.all },
    ...ASSET_STATUS.options
      .map((option) => ({
        value: option.value,
        label: option.label,
        count: counts[option.value],
      }))
      // A status nobody is in is noise in the row: keep it while its count is
      // unknown or it is the selected one.
      .filter((item) => item.count !== 0 || item.value === statusFilter),
  ]

  const openAsset = (id: string) =>
    navigate({ to: '/dashboard/assets/$id', params: { id } })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows,
    getId: assetRouteId,
    label: t`Instrumentos`,
    onOpenRecord: openAsset,
    prefetch: (id) =>
      void queryClient.prefetchQuery(assetDetailQueryOptions(id)),
  })

  return (
    <PageContainer width="wide">
      <ListHeader
        title={t`Instrumentos`}
        media={<IconTile icon={MeasuringInstrumentIcon} />}
        description={t`Os instrumentos dos clientes sob calibração no laboratório.`}
        facts={facts}
        updatedAt={settled ? dataUpdatedAt : undefined}
        primaryAction={
          <Button render={<Link to="/dashboard/assets/new" />}>
            <PlusIcon />
            {t`Novo instrumento`}
          </Button>
        }
      />

      {fleetEmpty ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={MeasuringInstrumentIcon}
            title={t`Nenhum instrumento cadastrado`}
            description={t`Cadastre os instrumentos dos seus clientes para abrir calibrações, acompanhar vencimentos e emitir certificados.`}
            actions={
              <Button render={<Link to="/dashboard/assets/new" />}>
                <PlusIcon />
                {t`Novo instrumento`}
              </Button>
            }
          />
        </TableState>
      ) : (
        <ListFrame>
          <ListToolbar>
            <AssetsSearchBox
              key={searchBoxKey}
              committed={search}
              onCommit={commitSearch}
            />
            <SavedViewTabs<StatusTab>
              value={tab}
              onValueChange={(next) => {
                setStatusFilter(next === 'all' ? '' : next)
                setPage(1)
              }}
              views={views}
              label={t`Filtrar por status`}
              personal={personalViews}
            />
            <ListToolbarEnd className="max-sm:w-full max-sm:flex-col max-sm:items-stretch">
              <div className="sm:w-48">
                <CustomerSearchCombobox
                  value={customerIdParam}
                  onValueChange={(customerId) => {
                    setCustomerIdParam(customerId)
                    setPage(1)
                  }}
                  size="sm"
                  placeholder={t`Filtrar por cliente…`}
                  aria-label={t`Filtrar por cliente`}
                />
              </div>
              <ListFilterMenu activeCount={assetTypeIdParam !== null ? 1 : 0}>
                {assetTypeMenu}
              </ListFilterMenu>
            </ListToolbarEnd>
          </ListToolbar>
          <FilterChips
            chips={chips}
            onClearAll={clearFilters}
            filterMenu={assetTypeMenu}
          />

          {error ? (
            <ListErrorState
              title={t`Não foi possível carregar os instrumentos`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isLoading && rows.length === 0 && hasFilters ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={MeasuringInstrumentIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum instrumento corresponde à busca ou aos filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block" ref={bindList}>
                <DataTable
                  columns={assetsColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  density="rich"
                  itemName="instrumentos"
                  getRowProps={getRowProps}
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label={t`Instrumentos`}>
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
                            // not "Instrumento" wins, otherwise the due signal.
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
                                {nextLabel(
                                  formatDate(asset.nextCalibrationDate),
                                )}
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

          {!error && total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={ASSETS_LIST_LIMIT}
                total={total}
                onPageChange={setPage}
                itemLabel={t`instrumentos`}
                order={t`ordenados por tag`}
                label={t`Paginação de instrumentos`}
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
      <AssetPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((asset) => assetRouteId(asset) === shownId)}
      />
    </PageContainer>
  )
}
