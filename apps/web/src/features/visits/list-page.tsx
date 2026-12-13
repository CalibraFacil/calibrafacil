import { plural, t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import { RefreshCwIcon } from 'lucide-react'

import { VISIT_STATUS } from '@calibra-facil/schemas/machines'
import { Badge } from '@calibra-facil/ui/badge'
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
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { OnSiteVisitIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { EmptyValue, TwoLineCell } from '@calibra-facil/ui/table-cells'
import { Toggle } from '@calibra-facil/ui/toggle'
import { formatAddress } from '@calibra-facil/shared/address'
import { formatLocale, formatNumber } from '@calibra-facil/shared/format'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { RecordIconTile } from '@/shared/related-records'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { formatVisitDay } from '@/features/visits/forms'
import { VISIT_LIST_SCOPES } from '@/features/visits/list-search'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import {
  VISITS_LIST_LIMIT,
  useVisitCounts,
  useVisitsListData,
} from '@/features/visits/queries'
import type { VisitsListData } from '@calibra-facil/contracts'
import { STATUS_HELP } from '@/lib/status-help'

type VisitRow = VisitsListData['data'][number]

const STATUS_FILTERS = ['', ...VISIT_STATUS.states] as const

/** The signals a visit row carries next to its status. */
function VisitSignals({ visit }: { visit: VisitRow }) {
  if (visit.rescheduleRequested) {
    return (
      <StatusBadge tone="warning">
        <RefreshCwIcon className="size-3" />
        {t`Reagendamento pedido`}
      </StatusBadge>
    )
  }
  if (visit.customerConfirmedAt && visit.status === 'CONFIRMED') {
    return <Badge variant="outline">{t`Cliente confirmou`}</Badge>
  }
  return null
}

const columns: ColumnDef<VisitRow>[] = [
  {
    id: 'scheduledAt',
    header: () => t`Data`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/visits/$id"
        params={{ id: String(row.original.id) }}
        // The row is the tab stop (Enter opens it); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium tabular-nums hover:underline"
      >
        {formatVisitDay(row.original.scheduledAt)}
      </Link>
    ),
  },
  {
    accessorKey: 'customerName',
    header: () => t`Cliente`,
    cell: ({ row }) => (
      <TwoLineCell
        truncate="lg"
        primary={
          <span className="font-medium">{row.original.customerName}</span>
        }
        secondary={formatAddress(row.original.address) || null}
      />
    ),
  },
  {
    accessorKey: 'technicianName',
    header: () => t`Técnico`,
    meta: { truncate: 'sm' },
    cell: ({ row }) => row.original.technicianName ?? <EmptyValue />,
  },
  {
    accessorKey: 'assetCount',
    header: () => t`Instrumentos`,
    meta: { numeric: true },
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        <StatusBadge
          tone={VISIT_STATUS.tone(row.original.status)}
          description={STATUS_HELP.visit[row.original.status]}
        >
          {VISIT_STATUS.label(row.original.status)}
        </StatusBadge>
        <VisitSignals visit={row.original} />
      </span>
    ),
  },
]

function matchesSearch(visit: VisitRow, query: string) {
  if (!query) return true
  const haystack = [
    visit.customerName,
    visit.technicianName,
    formatAddress(visit.address),
  ]
    .filter(Boolean)
    .join(' ')
    .toLocaleLowerCase(formatLocale())
  return haystack.includes(query.toLocaleLowerCase(formatLocale()))
}

export function VisitsPage() {
  const navigate = useNavigate()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  // Page, status tab, scope and the reschedule toggle live in the URL (the
  // route validates them), so a filtered list is shareable and Back returns to it.
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [status, setStatus] = useQueryState(
    'status',
    parseAsStringLiteral(STATUS_FILTERS).withDefault(''),
  )
  const [scope, setScope] = useQueryState(
    'scope',
    parseAsStringLiteral(VISIT_LIST_SCOPES).withDefault('mine'),
  )
  const [rescheduleRequested, setRescheduleRequested] = useQueryState(
    'reschedule',
    parseAsBoolean.withDefault(false),
  )
  // The visits API has no search parameter: the box filters the rows of the
  // page on screen, so it applies at once (no request to debounce).
  const [search, setSearch] = useState('')
  const query = search.trim()
  const mine = scope === 'mine'

  const enabled =
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable

  const { data, isPlaceholderData, error, refetch } = useVisitsListData({
    activeOrganizationId,
    enabled,
    page: urlPage,
    status,
    mine,
    rescheduleRequested,
  })
  const { counts, rescheduleRequested: rescheduleCount } = useVisitCounts({
    activeOrganizationId,
    enabled,
    mine,
  })

  const clamped = useClampedPage({
    page: urlPage,
    pageSize: VISITS_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: data?.data.length ?? 0,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !enabled || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title={t`Visitas indisponíveis offline`} />
  }

  const pageRows = data?.data ?? []
  const visits = pageRows.filter((visit) => matchesSearch(visit, query))
  const pageRowCount = formatNumber(pageRows.length)
  const visibleCount = formatNumber(visits.length)
  const filtered = Boolean(query || status || rescheduleRequested)
  const pageCount = data?.pagination.totalPages ?? 1
  const hasNextPage = page < pageCount
  const clearFilters = () => {
    setSearch('')
    void setStatus('')
    void setRescheduleRequested(false)
    void setPage(1)
  }
  const openVisit = (visit: VisitRow) =>
    navigate({ to: '/dashboard/visits/$id', params: { id: String(visit.id) } })

  const proposed = counts.PROPOSED ?? 0
  const metaItems = [
    counts.all === undefined
      ? null
      : {
          label: mine
            ? plural(counts.all, {
                0: '0 visitas atribuídas a você',
                one: '# visita atribuída a você',
                other: '# visitas atribuídas a você',
              })
            : plural(counts.all, {
                0: '0 visitas na unidade',
                one: '# visita na unidade',
                other: '# visitas na unidade',
              }),
        },
    proposed > 0
      ? {
          label: plural(proposed, {
            0: '0 aguardam confirmação',
            one: '# aguarda confirmação',
            other: '# aguardam confirmação',
          }),
          tone: 'warning' as const,
        }
      : null,
    rescheduleCount
      ? {
          label: t`${rescheduleCount} com reagendamento pedido`,
          tone: 'warning' as const,
        }
      : null,
  ].filter((item) => item !== null)

  const header = (
    <PageHeader
      title={t`Visitas`}
      media={<RecordIconTile kind="visit" />}
      meta={metaItems.length > 0 ? metaItems : undefined}
      description={
        metaItems.length > 0
          ? undefined
          : t`Visitas técnicas no local do cliente, com os instrumentos de cada viagem.`
      }
    />
  )

  const empty = !isLoading && visits.length === 0

  return (
    <PageContainer>
      {header}
      {urlSync}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={search}
            onValueChange={setSearch}
            placeholder={t`Filtrar nesta página…`}
            aria-label={t`Filtrar as visitas desta página por cliente, técnico ou endereço`}
            className="sm:w-60"
          />
          <ListFilterTabs
            value={status}
            onValueChange={(value) => {
              void setStatus(value)
              void setPage(1)
            }}
            items={STATUS_FILTERS.map((value) => ({
              value,
              label: value ? VISIT_STATUS.label(value) : t`Todas`,
              count: counts[value || 'all'],
            }))}
          />
          <ListToolbarEnd>
            {/* An exception queue: offered only while one exists (or is on). */}
            {rescheduleCount || rescheduleRequested ? (
              <Toggle
                variant="outline"
                size="sm"
                pressed={rescheduleRequested}
                onPressedChange={(pressed) => {
                  void setRescheduleRequested(pressed)
                  void setPage(1)
                }}
              >
                <RefreshCwIcon />
                {t`Reagendamento pedido`}
                {rescheduleCount ? (
                  <span className="font-normal text-muted-foreground text-xs tabular-nums">
                    {rescheduleCount}
                  </span>
                ) : null}
              </Toggle>
            ) : null}
            <ListFilterTabs
              aria-label={t`Escopo das visitas`}
              value={scope}
              onValueChange={(value) => {
                void setScope(value)
                void setPage(1)
              }}
              items={[
                { value: 'mine', label: t`Minhas` },
                { value: 'unit', label: t`Da unidade` },
              ]}
            />
          </ListToolbarEnd>
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as visitas`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
            <EmptyState
              size="sm"
              icon={OnSiteVisitIcon}
              title={
                query
                  ? t`Nenhum resultado nesta página`
                  : filtered
                    ? t`Nenhum resultado`
                    : t`Nenhuma visita`
              }
              description={
                query
                  ? t`Nenhuma das ${pageRowCount} visitas desta página combina com “${query}”. A busca filtra só a página aberta.`
                  : filtered
                    ? t`Nenhuma visita combina com os filtros aplicados.`
                    : mine
                      ? t`Você não tem visitas atribuídas. Veja as da unidade para encontrar as que ainda não têm técnico.`
                      : t`As visitas nascem da conversão de solicitações no local do cliente.`
              }
              actions={
                filtered ? (
                  <>
                    {query && hasNextPage ? (
                      <Button onClick={() => void setPage(page + 1)}>
                        {t`Próxima página`}
                      </Button>
                    ) : null}
                    <Button variant="outline" onClick={clearFilters}>
                      {t`Limpar filtros`}
                    </Button>
                  </>
                ) : mine ? (
                  <Button
                    variant="outline"
                    onClick={() => {
                      void setScope('unit')
                      void setPage(1)
                    }}
                  >
                    {t`Ver visitas da unidade`}
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/requests" />}
                  >
                    {t`Ver solicitações`}
                  </Button>
                )
              }
            />
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={columns}
                data={visits}
                isLoading={isLoading}
                density="rich"
                onRowClick={openVisit}
                itemName={t`visitas`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label={t`Visitas`}>
                  {visits.map((visit) => (
                    <StackedRow
                      key={visit.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/visits/$id"
                          params={{ id: String(visit.id) }}
                          {...props}
                        />
                      )}
                      icon={OnSiteVisitIcon}
                      title={
                        <span className="tabular-nums">
                          {formatVisitDay(visit.scheduledAt)}
                        </span>
                      }
                      subtitle={visit.customerName}
                      badge={
                        <span className="flex flex-col items-end gap-1">
                          <StatusBadge
                            tone={VISIT_STATUS.tone(visit.status)}
                            description={STATUS_HELP.visit[visit.status]}
                          >
                            {VISIT_STATUS.label(visit.status)}
                          </StatusBadge>
                          <VisitSignals visit={visit} />
                        </span>
                      }
                      facts={[
                        plural(visit.assetCount, {
                          0: '0 instrumentos',
                          one: '# instrumento',
                          other: '# instrumentos',
                        }),
                        visit.technicianName ?? t`Sem técnico`,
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
                  pageSize={VISITS_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={(next) => void setPage(next)}
                  // The search narrows only the page on screen (the API
                  // has no search): say how many of its rows match.
                  itemLabel={
                    query
                      ? t`visitas · ${visibleCount} de ${pageRowCount} nesta página`
                      : t`visitas`
                  }
                  label={t`Paginação de visitas`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
    </PageContainer>
  )
}
