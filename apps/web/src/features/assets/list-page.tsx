import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { recordRouteId } from '@/lib/route-identifiers'
import { plural, t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { BuildingIcon, PlusIcon, TagIcon } from 'lucide-react'
import { useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import { Button } from '@calibra-facil/ui/button'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { DataTable } from '@calibra-facil/ui/data-table'
import {
  FilterBar,
  FilterMenuButton,
  type FilterProperty,
} from '@calibra-facil/ui/filter-bar'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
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
import { useSavedViews } from '@/components/list/use-saved-views'
import { CopySelectionAction } from '@/components/list/copy-selection-action'
import {
  listShortcutHint,
  useListShortcuts,
} from '@/components/list/list-shortcuts'
import {
  LIST_DISPLAY_KEYS,
  groupRows,
  useListDisplay,
  visibleRowsOf,
} from '@/components/list/use-list-display'
import { useListSelection } from '@/components/list/use-list-selection'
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
import {
  buildAssetCalibrationStatus,
  formatDate,
} from '@/features/assets/detail-model'
import { CustomerSearchCombobox } from '@/features/customers/components/customer-search-combobox'
import { AssetsSearchBox } from '@/features/assets/components/assets-search-box'

type StatusTab = 'all' | (typeof ASSET_STATUS.states)[number]

const ASSET_PROPERTIES = [
  'serialNumber',
  'customerName',
  'nextCalibrationDate',
] as const

function assetDueBucket(asset: {
  status: string
  nextCalibrationDate?: string | Date | null
}) {
  if (!asset.nextCalibrationDate) return 'none'
  const level = buildAssetCalibrationStatus(asset).level
  if (level === 'overdue') return 'overdue'
  if (level === 'due_soon') return 'soon'
  return 'ok'
}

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
  const customerIdParam =
    rawCustomerId !== null && rawCustomerId > 0 ? rawCustomerId : null
  const assetTypeIdParam =
    rawAssetTypeId !== null && rawAssetTypeId > 0 ? rawAssetTypeId : null
  const [searchBoxKey, setSearchBoxKey] = useState(0)
  const commitSearch = (value: string) => {
    void setSearch(value)
    void setPage(1)
  }

  const display = useListDisplay<'status' | 'due'>({
    groupings: ['status', 'due'],
    properties: ASSET_PROPERTIES,
  })
  const pageSize = display.group === 'none' ? ASSETS_LIST_LIMIT : 100
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const { data: assetTypesData } = useAssetTypesData()

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useAssetsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: pageSize,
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
  const settled = data !== undefined && !isPlaceholderData
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize,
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
  const assetTypeRemoved =
    assetTypeIdParam !== null &&
    assetTypesData !== undefined &&
    selectedAssetType === undefined
  const filteredCustomerName =
    customerIdParam === null
      ? undefined
      : rows.find((asset) => asset.customerId === customerIdParam)?.customerName

  const personalViews = useSavedViews({
    listKey: 'assets',
    keys: [
      'status',
      'query',
      'customerId',
      'assetTypeId',
      ...LIST_DISPLAY_KEYS,
    ],
    tabKey: 'status',
  })
  const filterProperties: FilterProperty[] = [
    {
      id: 'assetTypeId',
      label: t`Tipo de instrumento`,
      icon: TagIcon,
      options: [
        ...assetTypes.map((type) => ({
          value: String(type.id),
          label: assetTypeLabel(type.slug, type.name),
        })),
        ...(assetTypeRemoved && assetTypeIdParam !== null
          ? [{ value: String(assetTypeIdParam), label: t`Tipo removido` }]
          : []),
      ],
    },
    ...(customerIdParam === null
      ? []
      : [
          {
            id: 'customerId',
            label: t`Cliente`,
            icon: BuildingIcon,
            options: [
              {
                value: String(customerIdParam),
                label: filteredCustomerName ?? t`cliente selecionado`,
              },
            ],
          },
        ]),
  ]
  const filterValues = {
    assetTypeId: assetTypeIdParam === null ? [] : [String(assetTypeIdParam)],
    customerId: customerIdParam === null ? [] : [String(customerIdParam)],
  }
  const changeFilter = (id: string, values: ReadonlyArray<string>) => {
    const next = values.at(-1)
    const value = next === undefined ? null : Number(next)
    if (id === 'assetTypeId') setAssetTypeIdParam(value)
    if (id === 'customerId') setCustomerIdParam(value)
    setPage(1)
  }

  const views: SavedView<StatusTab>[] = [
    { value: 'all', label: t`Todos`, count: counts.all },
    ...ASSET_STATUS.options
      .map((option) => ({
        value: option.value,
        label: option.label,
        count: counts[option.value],
      }))
      .filter((item) => item.count !== 0 || item.value === statusFilter),
  ]

  const openAsset = (id: string) =>
    navigate({ to: '/dashboard/assets/$id', params: { id } })
  const groups =
    display.group === 'none'
      ? undefined
      : display.group === 'status'
        ? groupRows(
            rows,
            (asset) => ASSET_STATUS.parse(asset.status) ?? 'ACTIVE',
            ASSET_STATUS.states.map((status) => ({
              id: status,
              label: ASSET_STATUS.label(status),
              leading: (
                <StatusGlyph
                  glyph={ASSET_STATUS.glyph(status)}
                  tone={ASSET_STATUS.tone(status)}
                />
              ),
            })),
          )
        : groupRows(rows, assetDueBucket, [
            {
              id: 'overdue',
              label: t`Calibração vencida`,
              leading: <StatusGlyph glyph="failed" tone="critical" />,
            },
            {
              id: 'soon',
              label: t`Vence em breve`,
              leading: <StatusGlyph glyph="waiting" tone="warning" />,
            },
            {
              id: 'ok',
              label: t`Em dia`,
              leading: <StatusGlyph glyph="done" tone="ok" />,
            },
            {
              id: 'none',
              label: t`Sem próxima calibração`,
              leading: <StatusGlyph glyph="planned" tone="neutral" />,
            },
          ])
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: recordRouteId,
  })
  useListShortcuts({
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    onToggleSelect: (id) => selection.toggle(id),
    getId: recordRouteId,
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
            primaryAction={{
              label: (
                <>
                  <PlusIcon />
                  {t`Novo instrumento`}
                </>
              ),
              render: <Link to="/dashboard/assets/new" />,
            }}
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
              <div className="flex items-center gap-1.5">
                <FilterMenuButton
                  activeCount={
                    filterValues.assetTypeId.length +
                    filterValues.customerId.length
                  }
                  properties={filterProperties}
                  values={filterValues}
                  onChange={changeFilter}
                  shortcut={listShortcutHint('filter')}
                />
                <ListDisplayOptions
                  groupings={[
                    { value: 'status', label: t`Status` },
                    { value: 'due', label: t`Próxima calibração` },
                  ]}
                  group={display.group}
                  onGroupChange={display.setGroup}
                  properties={[
                    { id: 'name', label: t`Instrumento`, locked: true },
                    { id: 'serialNumber', label: t`Nº de série` },
                    { id: 'customerName', label: t`Cliente` },
                    { id: 'nextCalibrationDate', label: t`Próxima calibração` },
                    { id: 'status', label: t`Status`, locked: true },
                  ]}
                  hidden={display.hidden}
                  onHiddenChange={display.setHidden}
                  modified={display.modified}
                  onReset={display.reset}
                />
              </div>
            </ListToolbarEnd>
          </ListToolbar>
          <FilterBar
            properties={filterProperties}
            values={filterValues}
            onChange={changeFilter}
            onClearAll={() => {
              setAssetTypeIdParam(null)
              setCustomerIdParam(null)
              setPage(1)
            }}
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
                title={t`Nenhum instrumento com estes filtros`}
                description={t`Nenhum instrumento corresponde à busca ou aos filtros aplicados.`}
                primaryAction={{
                  label: t`Limpar filtros`,
                  onClick: clearFilters,
                }}
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block" ref={bindList}>
                <DataTable
                  columns={assetsColumns}
                  data={rows}
                  groups={groups}
                  collapsedGroups={display.collapsed}
                  onToggleGroup={display.toggleGroup}
                  columnVisibility={display.columnVisibility}
                  selection={selection.tableSelection(
                    (asset) => t`Selecionar ${asset.tag}`,
                  )}
                  isLoading={isLoading}
                  meta={tableMeta}
                  density="rich"
                  itemName={t`instrumentos`}
                  getRowProps={getRowProps}
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label={t`Instrumentos`}>
                    {visibleRows.map((asset) => {
                      const due = assetDueLabel(asset)
                      return (
                        <StackedRow
                          key={asset.id}
                          link={(props) => (
                            <Link
                              to="/dashboard/assets/$id"
                              params={{ id: recordRouteId(asset) }}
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
                            asset.status !== 'ACTIVE' ? (
                              <AssetStatusBadge
                                key="signal"
                                status={asset.status}
                              />
                            ) : due ? (
                              <StatusBadge
                                key="signal"
                                glyph={
                                  due.tone === 'critical' ? 'failed' : 'waiting'
                                }
                                tone={due.tone}
                              >
                                {due.text}
                              </StatusBadge>
                            ) : null,
                            assetTypeLabel(
                              asset.assetTypeSlug,
                              asset.assetTypeName,
                            ),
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
                pageSize={pageSize}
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
      <BulkActionBar
        count={selection.count}
        label={plural(selection.count, {
          0: 'Nenhum selecionado',
          one: '# selecionado',
          other: '# selecionados',
        })}
        onClear={selection.clear}
      >
        <CopySelectionAction
          values={selection.selectedRows.map((asset) => asset.tag)}
          label={t`Copiar tags`}
          copied={(count) =>
            plural(count, {
              0: 'Nenhuma tag copiada',
              one: '# tag copiada',
              other: '# tags copiadas',
            })
          }
        />
      </BulkActionBar>
      <AssetPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((asset) => recordRouteId(asset) === shownId)}
      />
    </PageContainer>
  )
}
