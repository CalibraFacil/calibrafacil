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

import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { RecordIconTile } from '@/shared/related-records'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import { useListPeek } from '@/components/list/use-list-peek'
import { RequestPeek } from '@/features/requests/components/request-peek'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import { DataTable } from '@calibra-facil/ui/data-table'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  CALIBRATION_REQUESTS_LIST_LIMIT,
  calibrationRequestDetailQueryOptions,
  useCalibrationRequestStatusCounts,
  useCalibrationRequestsListData,
} from '@/features/requests/queries'
import type {
  CalibrationRequestListItem,
  CalibrationRequestStatus,
} from '@/features/requests/types'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { STATUS_HELP } from '@/lib/status-help'

/** View labels name the rows (plural), the badge one request's state. */
const VIEW_LABEL: Record<CalibrationRequestStatus, string> = {
  PENDING: 'Pendentes',
  UNDER_REVIEW: 'Em análise',
  APPROVED: 'Aprovadas',
  REJECTED: 'Recusadas',
  CONVERTED: 'Convertidas',
}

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
        // The row is the list's tab stop (peek); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        #{row.original.id}
      </Link>
    ),
  },
  {
    accessorKey: 'customerName',
    header: 'Cliente',
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
            {row.original.customerName}
          </TruncatedText>
        }
        secondary={
          row.original.submittedByName ? (
            <TruncatedText className={FLEX_FILL}>
              {row.original.submittedByName}
            </TruncatedText>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'itemCount',
    header: 'Instrumentos',
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
  },
  {
    accessorKey: 'requestedDueDate',
    header: 'Prazo pedido',
    cell: ({ row }) =>
      row.original.requestedDueDate ? (
        formatCalendarDate(row.original.requestedDueDate, 'date')
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'submittedAt',
    header: 'Enviada em',
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => formatInstant(row.original.submittedAt, 'date'),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <StatusBadge
        tone={CALIBRATION_REQUEST_STATUS.tone(row.original.status)}
        description={STATUS_HELP.calibrationRequest[row.original.status]}
      >
        {CALIBRATION_REQUEST_STATUS.label(row.original.status)}
      </StatusBadge>
    ),
  },
]

export function RequestsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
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

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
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
  const openRequest = (id: string) =>
    navigate({ to: '/dashboard/requests/$id', params: { id } })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows,
    getId: (request) => String(request.id),
    label: 'Solicitações',
    onOpenRecord: openRequest,
    prefetch: (id) => {
      if (activeOrganizationId)
        void queryClient.prefetchQuery(
          calibrationRequestDetailQueryOptions(activeOrganizationId, id),
        )
    },
  })

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title="Solicitações indisponíveis offline" />
  }

  // Triage is the PENDING requests (spec §2.3 `pendingCalibrationRequests`),
  // the same rows as the views panel's "Entrada · triagem" and the home's
  // "Solicitações para triar". One already in analysis is its own fact.
  const awaitingTriage = headerCounts.PENDING ?? 0
  const underReview = headerCounts.UNDER_REVIEW ?? 0
  const hasCounts = headerCounts.all !== undefined
  const filtered = Boolean(committedSearch || statusFilter)
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }
  const changeStatus = (value: CalibrationRequestStatus | '') => {
    void setStatusFilter(value)
    void setPage(1)
  }
  // A header fact narrows to exactly the rows it counts: no search, its status.
  const showOnly = (status: CalibrationRequestStatus) => {
    searchBox.reset()
    void setSearch('')
    changeStatus(status)
  }
  const views: SavedView<CalibrationRequestStatus | ''>[] = [
    { value: '', label: 'Todas', count: counts.all },
    ...CALIBRATION_REQUEST_STATUS.states.map((status) => ({
      value: status,
      label: VIEW_LABEL[status],
      count: counts[status],
    })),
  ]
  const facts: ListFact[] = hasCounts
    ? [
        {
          id: 'triage',
          label:
            awaitingTriage > 0
              ? `${awaitingTriage} ${awaitingTriage === 1 ? 'aguarda' : 'aguardam'} triagem`
              : 'Nenhuma aguarda triagem',
          tone: awaitingTriage > 0 ? 'warning' : undefined,
          onSelect: awaitingTriage > 0 ? () => showOnly('PENDING') : undefined,
        },
        ...(underReview > 0
          ? [
              {
                id: 'under-review',
                label: `${underReview} em análise`,
                onSelect: () => showOnly('UNDER_REVIEW'),
              },
            ]
          : []),
        { id: 'total', label: `${headerCounts.all} no total` },
      ]
    : []

  const header = (
    <ListHeader
      title="Solicitações"
      media={<RecordIconTile kind="request" />}
      facts={facts}
      updatedAt={data && !isPlaceholderData ? dataUpdatedAt : undefined}
      description="Pedidos de calibração enviados pelos clientes, para triar e converter em calibrações."
      secondaryActions={[
        {
          label: 'Nova calibração',
          icon: PlusIcon,
          render: <Link to="/dashboard/jobs/new" />,
        },
      ]}
    />
  )

  const empty = !isLoading && rows.length === 0

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder="Buscar por cliente ou observação…"
          />
          <SavedViewTabs
            value={statusFilter}
            onValueChange={changeStatus}
            views={views}
            label="Filtrar por status"
          />
        </ListToolbar>

        {error ? (
          <ListErrorState
            title="Não foi possível carregar as solicitações"
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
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
                    render={<Link to="/dashboard/service-orders/new" />}
                  >
                    Nova OS
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={columns}
                data={rows}
                isLoading={isLoading}
                density="rich"
                getRowProps={getRowProps}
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
                          description={
                            STATUS_HELP.calibrationRequest[request.status]
                          }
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
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={CALIBRATION_REQUESTS_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel="solicitações"
                  order="enviadas mais recentemente primeiro"
                  label="Paginação de solicitações"
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}
      <RequestPeek
        peek={peekProps}
        organizationId={activeOrganizationId}
        id={shownId}
        row={rows.find((request) => String(request.id) === shownId)}
      />
    </PageContainer>
  )
}
