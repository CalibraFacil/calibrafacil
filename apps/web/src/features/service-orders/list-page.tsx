import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusIcon } from 'lucide-react'

import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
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
import { FilterChips, type FilterChip } from '@/components/list/list-filters'
import { usePersonalViews } from '@/components/list/use-personal-views'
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

/**
 * The queues a front desk works through, the views panel's Operação queues
 * with the same names ("Aguardando cliente", "Prontas para retirada"); every
 * other status ("Em reparo" included) is in the "Mais status" menu, which
 * also keeps the tabs short enough for a phone.
 */
const QUICK_FILTERS = [
  { value: 'awaiting_tech_evaluation', label: msg`Aguardando avaliação` },
  { value: 'awaiting_quote_approval', label: msg`Aguardando cliente` },
  { value: 'ready_for_pickup', label: msg`Prontas para retirada` },
] as const satisfies ReadonlyArray<{
  value: ServiceOrderStatus
  label: MessageDescriptor
}>

function isQuickFilter(status: ServiceOrderStatus | '') {
  return QUICK_FILTERS.some((filter) => filter.value === status)
}

function serviceOrderPath(order: ServiceOrderListItem) {
  // Must match the link the prewarm is for: the public id, the one the detail
  // route is keyed by (the numeric id would warm `by-public-id/<serial>`, a 404).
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

/** Urgent, warranty and contract orders say so next to their number. */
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
            {/* The row is the list's tab stop (peek); the link stays for
                Cmd/Ctrl-click and a new tab. */}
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
    // Customer and instrument share the width the other columns leave, and
    // truncate first (tooltip on the cut name).
    accessorKey: 'customerName',
    header: () => t`Cliente`,
    meta: columnFit({ flex: 'half-from-xl' }),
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
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => row.original.responsibleTechnicianName || <EmptyValue />,
  },
  {
    accessorKey: 'totalQuotedCents',
    header: () => t`Valor`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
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
        <ServiceOrderStatusBadge status={orderStatus(row.original)} />
        <SyncStateBadge syncState={row.original.syncState} />
      </span>
    ),
  },
]

export function ServiceOrdersPage({
  technician,
}: {
  /** `me`: only the orders assigned to the signed-in user (the route's validated `?technician=`). */
  technician?: TechnicianScope
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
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
  // Written only to drop the scope; the value itself comes from the route.
  const [, setTechnicianParam] = useQueryState('technician')
  const personalViews = usePersonalViews({
    listKey: 'service-orders',
    keys: ['status', 'query', 'technician'],
    tabKey: 'status',
  })
  // The box follows the keys; the list and the tab counts follow the committed
  // (URL) value, which trails the last key by the debounce.
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const committedSearch = search.trim()
  // A scoped list waits for the session rather than flash everyone's orders.
  const enabled =
    Boolean(activeOrganizationId) && !isContextSwitching && scope.ready

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useServiceOrdersListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: SERVICE_ORDERS_LIST_LIMIT,
      search: committedSearch,
      statusFilter,
      ...(technicianId ? { technicianId } : {}),
    })

  // A status picked from the select that has no quick tab gets one of its own,
  // so exactly one tab is always pressed.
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
  // The header states facts about the orders in scope (the laboratory's, or
  // the technician's own), not about the search: its numbers ignore the box.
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
    pageSize: SERVICE_ORDERS_LIST_LIMIT,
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
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows,
    getId: (order) => order.publicId,
    label: t`Ordens de serviço`,
    onOpenRecord: openOrder,
    prefetch: (publicId) =>
      void queryClient.prefetchQuery(serviceOrderDetailQueryOptions(publicId)),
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
  const chips: FilterChip[] = technician
    ? [
        {
          id: 'technician',
          label: t`Atribuídas a mim`,
          text: t`Atribuídas a mim`,
          onRemove: clearTechnician,
        },
      ]
    : []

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
      primaryAction={
        <Button render={<Link to="/dashboard/service-orders/new" />}>
          <PlusIcon />
          {t`Nova OS`}
        </Button>
      }
    />
  )

  const empty = !isLoading && rows.length === 0

  return (
    <PageContainer width="wide">
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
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
        </ListToolbar>
        <FilterChips chips={chips} onClearAll={clearFilters} />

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
                title={t`Nenhum resultado`}
                description={t`Nenhuma OS combina com a busca e o filtro aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title={t`Nenhuma ordem de serviço ainda`}
                description={t`Abra uma OS no recebimento do instrumento para acompanhar avaliação, orçamento, execução e entrega.`}
                actions={
                  <Button render={<Link to="/dashboard/service-orders/new" />}>
                    <PlusIcon />
                    {t`Nova OS`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={serviceOrderColumns}
                data={rows}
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
                  {rows.map((order) => {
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
                          // The status label can be long ("Aguardando aprovação
                          // do orçamento"): it gets a line of its own instead
                          // of competing with the number for the title row.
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
                  pageSize={SERVICE_ORDERS_LIST_LIMIT}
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
      <ServiceOrderPeek
        peek={peekProps}
        publicId={shownId}
        row={rows.find((order) => order.publicId === shownId)}
      />
    </PageContainer>
  )
}
