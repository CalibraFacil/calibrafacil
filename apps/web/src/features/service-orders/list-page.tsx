import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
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
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { ServiceOrderIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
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
import { formatInstant, formatMoneyBRL } from '@calibra-facil/shared/format'

/** The queues a front desk works through; every other status is in the select. */
const QUICK_FILTERS = [
  { value: 'awaiting_tech_evaluation', label: 'Aguardando avaliação' },
  { value: 'awaiting_quote_approval', label: 'Aguardando aprovação' },
  { value: 'repair_in_progress', label: 'Em reparo' },
  { value: 'ready_for_pickup', label: 'Para retirada' },
] as const satisfies ReadonlyArray<{
  value: ServiceOrderStatus
  label: string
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
  children,
}: {
  order: ServiceOrderListItem
  className?: string
  children: React.ReactNode
}) {
  const prewarmIntentHandlers = usePathPrewarmIntent(serviceOrderPath(order))

  return (
    <Link
      to="/dashboard/service-orders/$publicId"
      params={{ publicId: order.publicId }}
      className={className}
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
    return <Badge variant="warning">Urgente</Badge>
  }
  if (priority === 'warranty') {
    return <Badge variant="info">Garantia</Badge>
  }
  if (priority === 'contract') {
    return <Badge variant="outline">Contrato</Badge>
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
    header: 'OS',
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <ServiceOrderDetailLink
          order={row.original}
          className="font-medium font-mono whitespace-nowrap hover:underline"
        >
          {row.original.serviceOrderNumber}
        </ServiceOrderDetailLink>
        <PriorityBadge priority={row.original.priority} />
        <span className="basis-full text-muted-foreground text-xs tabular-nums">
          {formatInstant(row.original.openedAt, 'date')}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'customerName',
    header: 'Cliente',
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="max-w-56 truncate font-medium">
          {row.original.customerName || '—'}
        </span>
        {row.original.unitName ? (
          <span className="truncate text-muted-foreground text-xs">
            {row.original.unitName}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'assetName',
    header: 'Instrumento',
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="max-w-52 truncate">{row.original.assetName}</span>
        {row.original.assetSerialNumber ? (
          <span className="font-mono text-muted-foreground text-xs">
            {row.original.assetSerialNumber}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'responsibleTechnicianName',
    header: 'Técnico',
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {row.original.responsibleTechnicianName || (
          <span className="text-muted-foreground">Sem técnico</span>
        )}
      </span>
    ),
  },
  {
    accessorKey: 'totalQuotedCents',
    header: () => <span className="block text-end">Valor</span>,
    cell: ({ row }) => {
      const value = orderValue(row.original)
      return (
        <span className="block text-end whitespace-nowrap tabular-nums">
          {value > 0 ? (
            formatMoneyBRL(value)
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </span>
      )
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <ServiceOrderStatusBadge
          status={orderStatus(row.original)}
          className="whitespace-nowrap"
        />
        <SyncStateBadge syncState={row.original.syncState} />
      </div>
    ),
  },
]

export function ServiceOrdersPage() {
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
    parseAsStringLiteral([...SERVICE_ORDER_STATUS.states, '']).withDefault(''),
  )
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
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching

  const { data, isPlaceholderData, error, refetch } = useServiceOrdersListData({
    activeOrganizationId,
    enabled,
    page: urlPage,
    limit: SERVICE_ORDERS_LIST_LIMIT,
    search: committedSearch,
    statusFilter,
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
  })
  // The header states facts about the laboratory's orders, not about the
  // search: its numbers ignore the box.
  const headerCounts = useServiceOrderStatusCounts({
    activeOrganizationId,
    enabled,
    search: '',
    statuses: ['', 'awaiting_quote_approval'],
  })

  const filtered = Boolean(committedSearch || statusFilter)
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
    void setPage(1)
  }
  const openOrder = (order: ServiceOrderListItem) =>
    navigate({
      to: '/dashboard/service-orders/$publicId',
      params: { publicId: order.publicId },
    })

  const header = (
    <PageHeader
      title="Ordens de serviço"
      media={<RecordIconTile kind="service-order" />}
      description={
        total === undefined
          ? 'Recebimento, avaliação, orçamento, execução e entrega de instrumentos.'
          : undefined
      }
      meta={
        total === undefined
          ? undefined
          : [
              { label: `${total} ${total === 1 ? 'ordem' : 'ordens'}` },
              ...(awaitingApproval
                ? [
                    {
                      label: `${awaitingApproval} aguardando aprovação do orçamento`,
                      tone: 'warning' as const,
                    },
                  ]
                : []),
            ]
      }
      primaryAction={
        <Button render={<Link to="/dashboard/service-orders/new" />}>
          <HugeiconsIcon icon={PlusSignIcon} />
          Nova OS
        </Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>
            Não foi possível carregar as ordens de serviço
          </AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const empty = !isLoading && rows.length === 0

  return (
    <PageContainer width="wide">
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder="Buscar OS, cliente ou série…"
            aria-label="Buscar por número da OS, cliente, instrumento ou série"
            className="sm:w-60"
          />
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={[
              { value: '', label: 'Todas', count: counts.get('') },
              ...QUICK_FILTERS.map((filter) => ({
                value: filter.value,
                label: filter.label,
                count: counts.get(filter.value),
              })),
              ...(extraStatus
                ? [
                    {
                      value: extraStatus,
                      label: SERVICE_ORDER_STATUS.label(extraStatus),
                      count: counts.get(extraStatus),
                    },
                  ]
                : []),
            ]}
          />
          <ListToolbarEnd>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                void setStatusFilter(SERVICE_ORDER_STATUS.parse(value) ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                aria-label="Filtrar por qualquer status"
                size="sm"
                className="w-36"
              >
                <span className="truncate">
                  {statusFilter
                    ? SERVICE_ORDER_STATUS.label(statusFilter)
                    : 'Mais status'}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos os status</SelectItem>
                {SERVICE_ORDER_STATUS.options.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {empty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title="Nenhum resultado"
                description="Nenhuma OS combina com a busca e o filtro aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ServiceOrderIcon}
                title="Nenhuma ordem de serviço ainda"
                description="Abra uma OS no recebimento do instrumento para acompanhar avaliação, orçamento, execução e entrega."
                actions={
                  <Button render={<Link to="/dashboard/service-orders/new" />}>
                    <HugeiconsIcon icon={PlusSignIcon} />
                    Nova OS
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={serviceOrderColumns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openOrder}
                itemName="ordens de serviço"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label="Ordens de serviço">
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
                          value > 0 ? formatMoneyBRL(value) : null,
                        ]}
                      />
                    )
                  })}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={SERVICE_ORDERS_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="ordens de serviço"
                    label="Paginação de ordens de serviço"
                  />
                </ListFooter>
              ) : null}
            </div>
          </>
        )}
      </ListFrame>
      {urlSync}
    </PageContainer>
  )
}
