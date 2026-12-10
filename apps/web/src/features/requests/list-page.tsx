import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusSignIcon } from '@hugeicons/core-free-icons'

import {
  CALIBRATION_REQUEST_STATUS,
  OPEN_CALIBRATION_REQUEST_STATUSES,
} from '@calibra-facil/schemas/machines'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { RecordIconTile } from '@/shared/related-records'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { DataTable } from '@calibra-facil/ui/data-table'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  CALIBRATION_REQUESTS_LIST_LIMIT,
  useCalibrationRequestStatusCounts,
  useCalibrationRequestsListData,
} from '@/features/requests/queries'
import type { CalibrationRequestListItem } from '@/features/requests/types'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

const STATUS_FILTERS = ['', ...CALIBRATION_REQUEST_STATUS.states] as const

// Module-level so the header/cell renderers are stable component types
// instead of being re-created on every render of the page.
const columns: ColumnDef<CalibrationRequestListItem>[] = [
  {
    accessorKey: 'id',
    header: 'Solicitação',
    cell: ({ row }) => (
      <Link
        to="/dashboard/requests/$id"
        params={{ id: String(row.original.id) }}
        className="font-medium font-mono whitespace-nowrap hover:underline"
      >
        #{row.original.id}
      </Link>
    ),
  },
  {
    accessorKey: 'customerName',
    header: 'Cliente',
    cell: ({ row }) => (
      <div className="flex min-w-0 flex-col">
        <span className="truncate font-medium">
          {row.original.customerName}
        </span>
        {row.original.submittedByName ? (
          <span className="truncate text-muted-foreground text-xs">
            {row.original.submittedByName}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'itemCount',
    header: () => <span className="block text-end">Instrumentos</span>,
    cell: ({ row }) => (
      <span className="block text-end tabular-nums">
        {row.original.itemCount}
      </span>
    ),
  },
  {
    accessorKey: 'requestedDueDate',
    header: 'Prazo pedido',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatCalendarDate(row.original.requestedDueDate, 'date')}
      </span>
    ),
  },
  {
    accessorKey: 'submittedAt',
    header: 'Enviada em',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatInstant(row.original.submittedAt, 'date')}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge tone={CALIBRATION_REQUEST_STATUS.tone(row.original.status)}>
        {CALIBRATION_REQUEST_STATUS.label(row.original.status)}
      </StatusBadge>
    ),
  },
]

export function RequestsPage() {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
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
    parseAsStringLiteral([
      ...CALIBRATION_REQUEST_STATUS.states,
      '',
    ]).withDefault(''),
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
  const enabled =
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable

  const { data, isPlaceholderData, error, refetch } =
    useCalibrationRequestsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: CALIBRATION_REQUESTS_LIST_LIMIT,
      search: committedSearch,
      statusFilter,
    })
  const counts = useCalibrationRequestStatusCounts({
    activeOrganizationId,
    enabled,
    search: committedSearch,
  })
  // The header states facts about the laboratory's requests, not about the
  // search: its numbers ignore the box.
  const headerCounts = useCalibrationRequestStatusCounts({
    activeOrganizationId,
    enabled,
    search: '',
  })

  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: CALIBRATION_REQUESTS_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !enabled || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title="Solicitações indisponíveis offline" />
  }

  const awaitingTriage = OPEN_CALIBRATION_REQUEST_STATUSES.reduce(
    (sum, status) => sum + (headerCounts[status] ?? 0),
    0,
  )
  const hasCounts = headerCounts.all !== undefined
  const filtered = Boolean(committedSearch || statusFilter)
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }
  const openRequest = (request: CalibrationRequestListItem) =>
    navigate({
      to: '/dashboard/requests/$id',
      params: { id: String(request.id) },
    })

  const header = (
    <PageHeader
      title="Solicitações"
      media={<RecordIconTile kind="request" />}
      meta={
        hasCounts
          ? [
              {
                label:
                  awaitingTriage > 0
                    ? `${awaitingTriage} ${awaitingTriage === 1 ? 'aguarda' : 'aguardam'} triagem`
                    : 'Nenhuma aguarda triagem',
                tone: awaitingTriage > 0 ? 'warning' : undefined,
              },
              { label: `${headerCounts.all} no total` },
            ]
          : undefined
      }
      description={
        hasCounts
          ? undefined
          : 'Pedidos de calibração enviados pelos clientes, para triar e converter em ordens de serviço.'
      }
      actions={[
        {
          label: 'Nova calibração',
          icon: PlusSignIcon,
          render: <Link to="/dashboard/jobs/new" />,
        },
      ]}
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar as solicitações</AlertTitle>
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
    <PageContainer>
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder="Buscar por cliente ou observação…"
          />
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={STATUS_FILTERS.map((value) => ({
              value,
              label: value ? CALIBRATION_REQUEST_STATUS.label(value) : 'Todas',
              count: counts[value || 'all'],
            }))}
          />
        </ListToolbar>

        {empty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title="Nenhum resultado"
                description="Nenhuma solicitação combina com a busca e o filtro aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title="Nenhuma solicitação ainda"
                description="Os pedidos enviados pelos clientes pelo portal aparecem aqui, prontos para triagem."
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/jobs/new" />}
                  >
                    Nova calibração
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={columns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openRequest}
                itemName="solicitações"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label="Solicitações">
                  {rows.map((request) => (
                    <StackedRow
                      key={request.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/requests/$id"
                          params={{ id: String(request.id) }}
                          {...props}
                        />
                      )}
                      icon={CalibrationRequestIcon}
                      title={<span className="font-mono">#{request.id}</span>}
                      subtitle={request.customerName}
                      badge={
                        <StatusBadge
                          tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
                        >
                          {CALIBRATION_REQUEST_STATUS.label(request.status)}
                        </StatusBadge>
                      }
                      facts={[
                        `${request.itemCount} ${request.itemCount === 1 ? 'instrumento' : 'instrumentos'}`,
                        `Enviada em ${formatInstant(request.submittedAt, 'date')}`,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={CALIBRATION_REQUESTS_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="solicitações"
                    label="Paginação de solicitações"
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
