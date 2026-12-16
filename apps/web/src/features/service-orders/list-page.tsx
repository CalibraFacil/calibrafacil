import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { NewServiceOrderButton } from '@/features/create-flows/create-buttons'
import { useOptionalCreateDialogs } from '@/features/create-flows/create-dialogs'
import { msg, plural, t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusIcon, UserRoundIcon } from 'lucide-react'

import { Badge } from '@calibra-facil/ui/badge'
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
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { ServiceOrderIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { usePathPrewarmIntent } from '@/lib/use-route-prewarm-intent'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  SERVICE_ORDERS_LIST_LIMIT,
  useServiceOrderStatusCounts,
  useServiceOrdersListData,
} from '@/features/service-orders/queries'
import type { ServiceOrderListItem } from '@/features/service-orders/types'
import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'
import { RecordIconTile } from '@/shared/related-records'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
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
import { useSavedViews } from '@/components/list/use-saved-views'
import { ListErrorState } from '@/components/list/list-states'
import { useListPeek } from '@/components/list/use-list-peek'
import { ServiceOrderPeek } from '@/features/service-orders/components/service-order-peek'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from '@calibra-facil/shared'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'
import { useSession } from '@calibra-facil/auth/client'
import {
  technicianIdForScope,
  type TechnicianScope,
} from '@/lib/technician-scope'
import { serviceOrderDetailQueryOptions } from '@/features/service-orders/queries'

const QUICK_FILTERS = [
  { value: 'awaiting_tech_evaluation', label: msg`Aguardando avaliação` },
  { value: 'awaiting_quote_approval', label: msg`Aguardando cliente` },
  { value: 'ready_for_pickup', label: msg`Prontas para retirada` },
] as const satisfies ReadonlyArray<{
  value: ServiceOrderStatus
  label: MessageDescriptor
}>

const GROUPED_PAGE_SIZE = 100

const SERVICE_ORDER_PROPERTIES = [
  'customerName',
  'assetName',
  'responsibleTechnicianName',
  'totalQuotedCents',
] as const

function isQuickFilter(status: ServiceOrderStatus | '') {
  return QUICK_FILTERS.some((filter) => filter.value === status)
}

function serviceOrderPath(order: ServiceOrderListItem) {
  return `/dashboard/service-orders/${order.publicId}`
}

function ServiceOrderDetailLink({
  order,
  className,
  tabIndex,
  children,
}: {
  order: ServiceOrderListItem
  className?: string
  tabIndex?: number
  children: React.ReactNode
}) {
  const prewarmIntentHandlers = usePathPrewarmIntent(serviceOrderPath(order))

  return (
    <Link
      to="/dashboard/service-orders/$publicId"
      params={{ publicId: order.publicId }}
      className={className}
      tabIndex={tabIndex}
      preload="intent"
      {...prewarmIntentHandlers}
    >
      {children}
    </Link>
  )
}

function PriorityBadge({
  priority,
}: {
  priority: ServiceOrderListItem['priority']
}) {
  if (priority === 'urgent') {
    return <Badge variant="warning">{t`Urgente`}</Badge>
  }
  if (priority === 'warranty') {
    return <Badge variant="info">{t`Garantia`}</Badge>
  }
  if (priority === 'contract') {
    return <Badge variant="outline">{t`Contrato`}</Badge>
  }
  return null
}

function orderStatus(order: ServiceOrderListItem): ServiceOrderStatus {
  return SERVICE_ORDER_STATUS.parse(order.status) ?? 'opened'
}

function orderValue(order: ServiceOrderListItem) {
  return order.totalApprovedCents || order.totalQuotedCents
}

const serviceOrderColumns: ColumnDef<ServiceOrderListItem>[] = [
  {
    accessorKey: 'serviceOrderNumber',
    header: () => t`OS`,
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className="flex items-center gap-2">
            <ServiceOrderDetailLink
              order={row.original}
              tabIndex={-1}
              className="font-medium font-mono hover:underline"
            >
              {row.original.serviceOrderNumber}
            </ServiceOrderDetailLink>
            <PriorityBadge priority={row.original.priority} />
          </span>
        }
        secondary={formatInstant(row.original.openedAt, 'date')}
      />
    ),
  },
  {
    accessorKey: 'customerName',
    header: () => t`Cliente`,
    meta: {
      ...columnFit({ flex: 'half-from-xl' }),
      empty: () => t`Sem cliente`,
    },
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          row.original.customerName ? (
            <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
              {row.original.customerName}
            </TruncatedText>
          ) : (
            <EmptyValue />
          )
        }
        secondary={
          row.original.unitName ? (
            <TruncatedText className={FLEX_FILL}>
              {row.original.unitName}
            </TruncatedText>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'assetName',
    header: () => t`Instrumento`,
    meta: columnFit({ flex: 'half', showFrom: 'xl' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={FLEX_FILL}>
            {row.original.assetName}
          </TruncatedText>
        }
        secondary={
          row.original.assetSerialNumber ? (
            <span className="font-mono">{row.original.assetSerialNumber}</span>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'responsibleTechnicianName',
    header: () => t`Técnico`,
    meta: { ...columnFit({ showFrom: '1440' }), empty: () => t`Sem técnico` },
    cell: ({ row }) => row.original.responsibleTechnicianName || <EmptyValue />,
  },
  {
    accessorKey: 'totalQuotedCents',
    header: () => t`Valor`,
    meta: {
      numeric: true,
      ...columnFit({ showFrom: 'xl' }),
      empty: () => t`Não orçada`,
    },
    cell: ({ row }) => {
      const value = orderValue(row.original)
      return value > 0 ? (
        formatMoney(value, row.original.currency)
      ) : (
        <EmptyValue />
      )
    },
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        <ServiceOrderStatusBadge
          status={orderStatus(row.original)}
          appearance="plain"
        />
        <SyncStateBadge syncState={row.original.syncState} />
      </span>
    ),
  },
]

export function ServiceOrdersPage({
  technician,
}: {
  technician?: TechnicianScope
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const createDialogs = useOptionalCreateDialogs()
  const { data: session } = useSession()
  const scope = technicianIdForScope(technician, session?.user.id)
  const technicianId = scope.technicianId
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
    parseAsStringLiteral([...SERVICE_ORDER_STATUS.states, '']).withDefault(''),
  )
  const [, setTechnicianParam] = useQueryState('technician')
  const personalViews = useSavedViews({
    listKey: 'service-orders',
    keys: ['status', 'query', 'technician', ...LIST_DISPLAY_KEYS],
    tabKey: 'status',
  })
  const display = useListDisplay<'status'>({
    groupings: ['status'],
    properties: SERVICE_ORDER_PROPERTIES,
  })
  const pageSize =
    display.group === 'none' ? SERVICE_ORDERS_LIST_LIMIT : GROUPED_PAGE_SIZE
  const searchInput = useRef<HTMLInputElement>(null)
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const committedSearch = search.trim()
  const enabled =
    Boolean(activeOrganizationId) && !isContextSwitching && scope.ready

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useServiceOrdersListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: pageSize,
      search: committedSearch,
      statusFilter,
      ...(technicianId ? { technicianId } : {}),
    })

  const extraStatus =
    statusFilter && !isQuickFilter(statusFilter) ? statusFilter : null
  const counts = useServiceOrderStatusCounts({
    activeOrganizationId,
    enabled,
    search: committedSearch,
    statuses: [
      '',
      ...QUICK_FILTERS.map((filter) => filter.value),
      ...(extraStatus ? [extraStatus] : []),
    ],
    ...(technicianId ? { technicianId } : {}),
  })
  const headerCounts = useServiceOrderStatusCounts({
    activeOrganizationId,
    enabled,
    search: '',
    statuses: ['', 'awaiting_quote_approval'],
    ...(technicianId ? { technicianId } : {}),
  })

  const filtered = Boolean(committedSearch || statusFilter || technician)
  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !enabled || clamped.isLoading
  const total = headerCounts.get('')
  const awaitingApproval = headerCounts.get('awaiting_quote_approval')
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setTechnicianParam(null)
    void setPage(1)
  }
  const clearTechnician = () => {
    void setTechnicianParam(null)
    void setPage(1)
  }
  const openOrder = (publicId: string) =>
    navigate({
      to: '/dashboard/service-orders/$publicId',
      params: { publicId },
    })
  const groups =
    display.group === 'none'
      ? undefined
      : groupRows(
          rows,
          (order) => orderStatus(order),
          SERVICE_ORDER_STATUS.states.map((status) => ({
            id: status,
            label: SERVICE_ORDER_STATUS.label(status),
            leading: (
              <StatusGlyph
                glyph={SERVICE_ORDER_STATUS.glyph(status)}
                tone={SERVICE_ORDER_STATUS.tone(status)}
              />
            ),
          })),
        )
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: (order) => order.publicId,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    getId: (order) => order.publicId,
    label: t`Ordens de serviço`,
    onOpenRecord: openOrder,
    prefetch: (publicId) =>
      void queryClient.prefetchQuery(serviceOrderDetailQueryOptions(publicId)),
    onToggleSelect: (id) => selection.toggle(id),
  })
  useListShortcuts({
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const changeStatus = (value: ServiceOrderStatus | '') => {
    void setStatusFilter(value)
    void setPage(1)
  }

  const views: SavedView<ServiceOrderStatus | ''>[] = [
    { value: '', label: t`Todas`, count: counts.get('') },
    ...QUICK_FILTERS.map((filter) => ({
      value: filter.value,
      label: i18n._(filter.label),
      count: counts.get(filter.value),
    })),
  ]
  const moreViews: SavedView<ServiceOrderStatus | ''>[] =
    SERVICE_ORDER_STATUS.options
      .filter((option) => !isQuickFilter(option.value))
      .map((option) => ({
        value: option.value,
        label: option.label,
        count:
          option.value === extraStatus ? counts.get(option.value) : undefined,
      }))
  const filterProperties: FilterProperty[] = [
    {
      id: 'technician',
      label: t`Técnico`,
      icon: UserRoundIcon,
      options: [{ value: 'me', label: t`Atribuídas a mim` }],
    },
  ]
  const filterValues = { technician: technician ? ['me'] : [] }
  const changeFilter = (id: string, values: ReadonlyArray<string>) => {
    if (id !== 'technician') return
    if (values.includes('me')) {
      void setTechnicianParam('me')
      void setPage(1)
    } else clearTechnician()
  }

  const facts: ListFact[] =
    total === undefined
      ? []
      : [
          {
            id: 'total',
            label: plural(total, {
              0: '# ordens',
              one: '# ordem',
              other: '# ordens',
            }),
          },
          ...(awaitingApproval
            ? [
                {
                  id: 'awaiting-approval',
                  label: t`${awaitingApproval} aguardando aprovação do orçamento`,
                  tone: 'warning' as const,
                  onSelect: () => {
                    searchBox.reset()
                    void setSearch('')
                    changeStatus('awaiting_quote_approval')
                  },
                },
              ]
            : []),
        ]

  const header = (
    <ListHeader
      title={t`Ordens de serviço`}
      media={<RecordIconTile kind="service-order" />}
      description={t`Recebimento, avaliação, orçamento, execução e entrega de instrumentos.`}
      facts={facts}
      updatedAt={data && !isPlaceholderData ? dataUpdatedAt : undefined}
      primaryAction={<NewServiceOrderButton />}
    />
  )

  const empty = !isLoading && rows.length === 0

  return (
    <PageContainer width="wide">
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            inputRef={searchInput}
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar OS, cliente ou série…`}
            aria-label={t`Buscar por número da OS, cliente, instrumento ou série`}
            className="sm:w-60"
          />
          <SavedViewTabs
            value={statusFilter}
            onValueChange={changeStatus}
            views={views}
            moreViews={moreViews}
            label={t`Filtrar por status`}
            personal={personalViews}
          />
          <ListToolbarEnd className="gap-1.5">
            <FilterMenuButton
              activeCount={filterValues.technician.length}
              properties={filterProperties}
              values={filterValues}
              onChange={changeFilter}
              shortcut={listShortcutHint('filter')}
            />
            <ListDisplayOptions
              groupings={[{ value: 'status', label: t`Etapa` }]}
              group={display.group}
              onGroupChange={display.setGroup}
              properties={[
                { id: 'serviceOrderNumber', label: t`OS`, locked: true },
                { id: 'customerName', label: t`Cliente` },
                { id: 'assetName', label: t`Instrumento` },
                { id: 'responsibleTechnicianName', label: t`Técnico` },
                { id: 'totalQuotedCents', label: t`Valor` },
                { id: 'status', label: t`Status`, locked: true },
              ]}
              hidden={display.hidden}
              onHiddenChange={display.setHidden}
              modified={display.modified}
              onReset={display.reset}
            />
          </ListToolbarEnd>
        </ListToolbar>
        <FilterBar
          properties={filterProperties}
          values={filterValues}
          onChange={changeFilter}
          onClearAll={clearTechnician}
        />

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as ordens de serviço`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title={t`Nenhuma OS com estes filtros`}
                description={t`Nenhuma OS combina com a busca e o filtro aplicados.`}
                primaryAction={{
                  label: t`Limpar filtros`,
                  onClick: clearFilters,
                }}
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title={t`Nenhuma ordem de serviço ainda`}
                description={t`Abra uma OS no recebimento do instrumento para acompanhar avaliação, orçamento, execução e entrega.`}
                primaryAction={{
                  label: (
                    <>
                      <PlusIcon />
                      {t`Nova OS`}
                    </>
                  ),
                  ...(createDialogs
                    ? {
                        onClick: () =>
                          createDialogs.openCreate('service-order'),
                      }
                    : { render: <Link to="/dashboard/service-orders/new" /> }),
                }}
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={serviceOrderColumns}
                data={rows}
                groups={groups}
                collapsedGroups={display.collapsed}
                onToggleGroup={display.toggleGroup}
                columnVisibility={display.columnVisibility}
                selection={selection.tableSelection(
                  (order) => t`Selecionar ${order.serviceOrderNumber}`,
                )}
                isLoading={isLoading}
                density="rich"
                getRowProps={getRowProps}
                itemName={t`ordens de serviço`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label={t`Ordens de serviço`}>
                  {visibleRows.map((order) => {
                    const value = orderValue(order)
                    return (
                      <StackedRow
                        key={order.id}
                        link={(props) => (
                          <ServiceOrderDetailLink order={order} {...props} />
                        )}
                        icon={ServiceOrderIcon}
                        title={
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="whitespace-nowrap font-mono">
                              {order.serviceOrderNumber}
                            </span>
                            <PriorityBadge priority={order.priority} />
                          </span>
                        }
                        subtitle={order.customerName}
                        facts={[
                          <ServiceOrderStatusBadge
                            key="status"
                            status={orderStatus(order)}
                          />,
                          order.assetName,
                          formatInstant(order.openedAt, 'date'),
                          value > 0 ? formatMoney(value, order.currency) : null,
                        ]}
                      />
                    )
                  })}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={pageSize}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`ordens de serviço`}
                  order={t`mais recentes primeiro`}
                  label={t`Paginação de ordens de serviço`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}
      <BulkActionBar
        count={selection.count}
        label={plural(selection.count, {
          0: 'Nenhuma selecionada',
          one: '# selecionada',
          other: '# selecionadas',
        })}
        onClear={selection.clear}
      >
        <CopySelectionAction
          values={selection.selectedRows.map(
            (order) => order.serviceOrderNumber,
          )}
          label={t`Copiar números`}
          copied={(count) =>
            plural(count, {
              0: 'Nenhum número copiado',
              one: '# número copiado',
              other: '# números copiados',
            })
          }
        />
      </BulkActionBar>
      <ServiceOrderPeek
        peek={peekProps}
        publicId={shownId}
        row={rows.find((order) => order.publicId === shownId)}
      />
    </PageContainer>
  )
}
