import { msg, plural, t } from '@lingui/core/macro'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { NewRequestButton } from '@/features/create-flows/create-buttons'
import { requestChannelPhrase } from '@/features/requests/channel-labels'
import { usePeekCan } from '@/components/list/peek-access'
import { useOptionalCreateDialogs } from '@/features/create-flows/create-dialogs'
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
import { useRef } from 'react'

import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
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
import { CopySelectionAction } from '@/components/list/copy-selection-action'
import { useListShortcuts } from '@/components/list/list-shortcuts'
import {
  LIST_DISPLAY_KEYS,
  groupRows,
  useListDisplay,
  visibleRowsOf,
} from '@/components/list/use-list-display'
import { useListSelection } from '@/components/list/use-list-selection'
import { useSavedViews } from '@/components/list/use-saved-views'
import { RequestPeek } from '@/features/requests/components/request-peek'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { DataTable } from '@calibra-facil/ui/data-table'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { CloudOnlyOfflineState } from '@/runtime/sync-status-controls'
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

const VIEW_LABEL: Record<CalibrationRequestStatus, MessageDescriptor> = {
  PENDING: msg`Pendentes`,
  UNDER_REVIEW: msg`Em análise`,
  APPROVED: msg`Aprovadas`,
  REJECTED: msg`Recusadas`,
  CONVERTED: msg`Convertidas`,
}

function requestStackedFacts(request: CalibrationRequestListItem) {
  const submittedOn = formatInstant(request.submittedAt, 'date')
  return [
    plural(request.itemCount, {
      0: '0 instrumentos',
      one: '# instrumento',
      other: '# instrumentos',
    }),
    t`Enviada em ${submittedOn}`,
    ...[requestChannelPhrase(request.channel)].filter(
      (phrase): phrase is string => phrase !== null,
    ),
  ]
}

const REQUEST_PROPERTIES = [
  'customerName',
  'itemCount',
  'requestedDueDate',
  'submittedAt',
] as const

const columns: ColumnDef<CalibrationRequestListItem>[] = [
  {
    accessorKey: 'id',
    header: () => t`Solicitação`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/requests/$id"
        params={{ id: row.original.publicId }}
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        #{row.original.id}
      </Link>
    ),
  },
  {
    accessorKey: 'customerName',
    header: () => t`Cliente`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
            {row.original.customerName}
          </TruncatedText>
        }
        secondary={
          row.original.submittedByName ||
          requestChannelPhrase(row.original.channel) ? (
            <TruncatedText className={FLEX_FILL}>
              {[
                row.original.submittedByName,
                requestChannelPhrase(row.original.channel),
              ]
                .filter(Boolean)
                .join(' · ')}
            </TruncatedText>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'itemCount',
    header: () => t`Instrumentos`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
  },
  {
    accessorKey: 'requestedDueDate',
    header: () => t`Prazo pedido`,
    meta: { empty: () => t`Sem prazo` },
    cell: ({ row }) =>
      row.original.requestedDueDate ? (
        formatCalendarDate(row.original.requestedDueDate, 'date')
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'submittedAt',
    header: () => t`Enviada em`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => formatInstant(row.original.submittedAt, 'date'),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <StatusBadge
        appearance="plain"
        glyph={CALIBRATION_REQUEST_STATUS.glyph(row.original.status)}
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
  const createDialogs = useOptionalCreateDialogs()
  const canLogRequest = usePeekCan()({ request: ['create'] })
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
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const committedSearch = search.trim()
  const display = useListDisplay<'status'>({
    groupings: ['status'],
    properties: REQUEST_PROPERTIES,
  })
  const pageSize =
    display.group === 'none' ? CALIBRATION_REQUESTS_LIST_LIMIT : 100
  const savedViews = useSavedViews({
    listKey: 'requests',
    keys: ['status', 'query', ...LIST_DISPLAY_KEYS],
    tabKey: 'status',
  })
  const searchInput = useRef<HTMLInputElement>(null)
  const enabled =
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useCalibrationRequestsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      limit: pageSize,
      search: committedSearch,
      statusFilter,
    })
  const counts = useCalibrationRequestStatusCounts({
    activeOrganizationId,
    enabled,
    search: committedSearch,
  })
  const headerCounts = useCalibrationRequestStatusCounts({
    activeOrganizationId,
    enabled,
    search: '',
  })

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
  const openRequest = (id: string) =>
    navigate({ to: '/dashboard/requests/$id', params: { id } })
  const groups =
    display.group === 'none'
      ? undefined
      : groupRows(
          rows,
          (request) => request.status,
          CALIBRATION_REQUEST_STATUS.states.map((status) => ({
            id: status,
            label: CALIBRATION_REQUEST_STATUS.label(status),
            leading: (
              <StatusGlyph
                glyph={CALIBRATION_REQUEST_STATUS.glyph(status)}
                tone={CALIBRATION_REQUEST_STATUS.tone(status)}
              />
            ),
          })),
        )
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: (request) => request.publicId,
  })
  useListShortcuts({
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    onToggleSelect: (id) => selection.toggle(id),
    getId: (request) => request.publicId,
    label: t`Solicitações`,
    onOpenRecord: openRequest,
    prefetch: (id) => {
      if (activeOrganizationId)
        void queryClient.prefetchQuery(
          calibrationRequestDetailQueryOptions(activeOrganizationId, id),
        )
    },
  })

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title={t`Solicitações indisponíveis offline`} />
    )
  }

  const awaitingTriage = headerCounts.PENDING ?? 0
  const underReview = headerCounts.UNDER_REVIEW ?? 0
  const hasCounts = headerCounts.all !== undefined
  const totalCount = headerCounts.all ?? 0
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
  const showOnly = (status: CalibrationRequestStatus) => {
    searchBox.reset()
    void setSearch('')
    changeStatus(status)
  }
  const views: SavedView<CalibrationRequestStatus | ''>[] = [
    { value: '', label: t`Todas`, count: counts.all },
    ...CALIBRATION_REQUEST_STATUS.states.map((status) => ({
      value: status,
      label: i18n._(VIEW_LABEL[status]),
      count: counts[status],
    })),
  ]
  const facts: ListFact[] = hasCounts
    ? [
        {
          id: 'triage',
          label:
            awaitingTriage > 0
              ? plural(awaitingTriage, {
                  0: '0 aguardam triagem',
                  one: '# aguarda triagem',
                  other: '# aguardam triagem',
                })
              : t`Nenhuma aguarda triagem`,
          tone: awaitingTriage > 0 ? 'warning' : undefined,
          onSelect: awaitingTriage > 0 ? () => showOnly('PENDING') : undefined,
        },
        ...(underReview > 0
          ? [
              {
                id: 'under-review',
                label: t`${underReview} em análise`,
                onSelect: () => showOnly('UNDER_REVIEW'),
              },
            ]
          : []),
        { id: 'total', label: t`${totalCount} no total` },
      ]
    : []

  const header = (
    <ListHeader
      title={t`Solicitações`}
      media={<RecordIconTile kind="request" />}
      facts={facts}
      updatedAt={data && !isPlaceholderData ? dataUpdatedAt : undefined}
      description={t`Pedidos de calibração dos clientes, pelo portal, telefone ou e-mail, para triar e converter em calibrações.`}
      primaryAction={canLogRequest ? <NewRequestButton /> : undefined}
      secondaryActions={[
        {
          label: t`Nova calibração`,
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
            inputRef={searchInput}
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar por cliente ou observação…`}
          />
          <SavedViewTabs
            value={statusFilter}
            onValueChange={changeStatus}
            views={views}
            label={t`Filtrar por status`}
            personal={savedViews}
          />
          <ListToolbarEnd>
            <ListDisplayOptions
              groupings={[{ value: 'status', label: t`Status` }]}
              group={display.group}
              onGroupChange={display.setGroup}
              properties={[
                { id: 'id', label: t`Solicitação`, locked: true },
                { id: 'customerName', label: t`Cliente` },
                { id: 'itemCount', label: t`Instrumentos` },
                { id: 'requestedDueDate', label: t`Prazo pedido` },
                { id: 'submittedAt', label: t`Enviada em` },
                { id: 'status', label: t`Status`, locked: true },
              ]}
              hidden={display.hidden}
              onHiddenChange={display.setHidden}
              modified={display.modified}
              onReset={display.reset}
            />
          </ListToolbarEnd>
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as solicitações`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title={t`Nenhuma solicitação com estes filtros`}
                description={t`Nenhuma solicitação combina com a busca e o filtro aplicados.`}
                primaryAction={{
                  label: t`Limpar filtros`,
                  onClick: clearFilters,
                }}
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title={t`Nenhuma solicitação ainda`}
                description={t`Os pedidos enviados pelos clientes pelo portal, e os que o laboratório recebe por telefone ou e-mail, aparecem aqui prontos para triagem.`}
                primaryAction={
                  canLogRequest && createDialogs
                    ? {
                        label: t`Registrar solicitação`,
                        onClick: () => createDialogs.openCreate('request'),
                      }
                    : {
                        label: t`Nova OS`,
                        render: <Link to="/dashboard/service-orders/new" />,
                      }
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
                groups={groups}
                collapsedGroups={display.collapsed}
                onToggleGroup={display.toggleGroup}
                columnVisibility={display.columnVisibility}
                selection={selection.tableSelection(
                  (request) => t`Selecionar a solicitação ${request.id}`,
                )}
                isLoading={isLoading}
                density="rich"
                getRowProps={getRowProps}
                itemName={t`solicitações`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label={t`Solicitações`}>
                  {visibleRows.map((request) => (
                    <StackedRow
                      key={request.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/requests/$id"
                          params={{ id: request.publicId }}
                          {...props}
                        />
                      )}
                      icon={CalibrationRequestIcon}
                      title={<span className="font-mono">#{request.id}</span>}
                      subtitle={request.customerName}
                      badge={
                        <StatusBadge
                          glyph={CALIBRATION_REQUEST_STATUS.glyph(
                            request.status,
                          )}
                          tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
                          description={
                            STATUS_HELP.calibrationRequest[request.status]
                          }
                        >
                          {CALIBRATION_REQUEST_STATUS.label(request.status)}
                        </StatusBadge>
                      }
                      facts={requestStackedFacts(request)}
                    />
                  ))}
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
                  itemLabel={t`solicitações`}
                  order={t`enviadas mais recentemente primeiro`}
                  label={t`Paginação de solicitações`}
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
          values={selection.selectedRows.map((request) => `#${request.id}`)}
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
      <RequestPeek
        peek={peekProps}
        organizationId={activeOrganizationId}
        id={shownId}
        row={rows.find((request) => request.publicId === shownId)}
      />
    </PageContainer>
  )
}
