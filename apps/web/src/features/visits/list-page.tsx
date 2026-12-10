import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import type { ColumnDef } from '@tanstack/react-table'
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  RefreshIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { VISIT_STATUS } from '@calibra-facil/schemas/machines'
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
import { OnSiteVisitIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Toggle } from '@calibra-facil/ui/toggle'
import { formatAddress } from '@calibra-facil/shared/address'
import { formatNumber } from '@calibra-facil/shared/format'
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

type VisitRow = VisitsListData['data'][number]

const STATUS_FILTERS = ['', ...VISIT_STATUS.states] as const

/** The signals a visit row carries next to its status. */
function VisitSignals({ visit }: { visit: VisitRow }) {
  if (visit.rescheduleRequested) {
    return (
      <StatusBadge tone="warning">
        <HugeiconsIcon icon={RefreshIcon} className="size-3" />
        Reagendamento pedido
      </StatusBadge>
    )
  }
  if (visit.customerConfirmedAt && visit.status === 'CONFIRMED') {
    return <Badge variant="outline">Cliente confirmou</Badge>
  }
  return null
}

const columns: ColumnDef<VisitRow>[] = [
  {
    id: 'scheduledAt',
    header: 'Data',
    cell: ({ row }) => (
      <Link
        to="/dashboard/visits/$id"
        params={{ id: String(row.original.id) }}
        className="font-medium tabular-nums whitespace-nowrap hover:underline"
      >
        {formatVisitDay(row.original.scheduledAt)}
      </Link>
    ),
  },
  {
    accessorKey: 'customerName',
    header: 'Cliente',
    cell: ({ row }) => {
      const address = formatAddress(row.original.address)
      return (
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">
            {row.original.customerName}
          </span>
          {address ? (
            <span className="max-w-72 truncate text-muted-foreground text-xs">
              {address}
            </span>
          ) : null}
        </div>
      )
    },
  },
  {
    accessorKey: 'technicianName',
    header: 'Técnico',
    cell: ({ row }) =>
      row.original.technicianName ?? (
        <span className="text-muted-foreground">Sem técnico</span>
      ),
  },
  {
    accessorKey: 'assetCount',
    header: () => <span className="block text-end">Instrumentos</span>,
    cell: ({ row }) => (
      <span className="block text-end tabular-nums">
        {row.original.assetCount}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <div className="flex flex-wrap items-center gap-1.5">
        <StatusBadge tone={VISIT_STATUS.tone(row.original.status)}>
          {VISIT_STATUS.label(row.original.status)}
        </StatusBadge>
        <VisitSignals visit={row.original} />
      </div>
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
    .toLocaleLowerCase('pt-BR')
  return haystack.includes(query.toLocaleLowerCase('pt-BR'))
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
    return <CloudOnlyOfflineState title="Visitas indisponíveis offline" />
  }

  const pageRows = data?.data ?? []
  const visits = pageRows.filter((visit) => matchesSearch(visit, query))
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
          label: `${counts.all} ${counts.all === 1 ? 'visita' : 'visitas'}${mine ? ' atribuídas a você' : ' na unidade'}`,
        },
    proposed > 0
      ? {
          label: `${proposed} ${proposed === 1 ? 'aguarda' : 'aguardam'} confirmação`,
          tone: 'warning' as const,
        }
      : null,
    rescheduleCount
      ? {
          label: `${rescheduleCount} com reagendamento pedido`,
          tone: 'warning' as const,
        }
      : null,
  ].filter((item) => item !== null)

  const header = (
    <PageHeader
      title="Visitas"
      media={<RecordIconTile kind="visit" />}
      meta={metaItems.length > 0 ? metaItems : undefined}
      description={
        metaItems.length > 0
          ? undefined
          : 'Visitas técnicas no local do cliente, com os instrumentos de cada viagem.'
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar as visitas</AlertTitle>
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

  const empty = !isLoading && visits.length === 0

  return (
    <PageContainer>
      {header}
      {urlSync}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={search}
            onValueChange={setSearch}
            placeholder="Filtrar nesta página…"
            aria-label="Filtrar as visitas desta página por cliente, técnico ou endereço"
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
              label: value ? VISIT_STATUS.label(value) : 'Todas',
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
                <HugeiconsIcon icon={RefreshIcon} />
                Reagendamento pedido
                {rescheduleCount ? (
                  <span className="font-normal text-muted-foreground text-xs tabular-nums">
                    {rescheduleCount}
                  </span>
                ) : null}
              </Toggle>
            ) : null}
            <ListFilterTabs
              aria-label="Escopo das visitas"
              value={scope}
              onValueChange={(value) => {
                void setScope(value)
                void setPage(1)
              }}
              items={[
                { value: 'mine', label: 'Minhas' },
                { value: 'unit', label: 'Da unidade' },
              ]}
            />
          </ListToolbarEnd>
        </ListToolbar>

        {empty ? (
          <div className="rounded-xl border bg-card">
            <EmptyState
              size="sm"
              icon={OnSiteVisitIcon}
              title={
                query
                  ? 'Nenhum resultado nesta página'
                  : filtered
                    ? 'Nenhum resultado'
                    : 'Nenhuma visita'
              }
              description={
                query
                  ? `Nenhuma das ${formatNumber(pageRows.length)} visitas desta página combina com “${query}”. A busca filtra só a página aberta.`
                  : filtered
                    ? 'Nenhuma visita combina com os filtros aplicados.'
                    : mine
                      ? 'Você não tem visitas atribuídas. Veja as da unidade para encontrar as que ainda não têm técnico.'
                      : 'As visitas nascem da conversão de solicitações no local do cliente.'
              }
              actions={
                filtered ? (
                  <>
                    {query && hasNextPage ? (
                      <Button onClick={() => void setPage(page + 1)}>
                        Próxima página
                      </Button>
                    ) : null}
                    <Button variant="outline" onClick={clearFilters}>
                      Limpar filtros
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
                    Ver visitas da unidade
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/requests" />}
                  >
                    Ver solicitações
                  </Button>
                )
              }
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={columns}
                data={visits}
                isLoading={isLoading}
                onRowClick={openVisit}
                itemName="visitas"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton />
              ) : (
                <StackedRows label="Visitas">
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
                          <StatusBadge tone={VISIT_STATUS.tone(visit.status)}>
                            {VISIT_STATUS.label(visit.status)}
                          </StatusBadge>
                          <VisitSignals visit={visit} />
                        </span>
                      }
                      facts={[
                        `${visit.assetCount} ${visit.assetCount === 1 ? 'instrumento' : 'instrumentos'}`,
                        visit.technicianName ?? 'Sem técnico',
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                {query ? (
                  <>
                    <span>
                      {formatNumber(visits.length)} de{' '}
                      {formatNumber(pageRows.length)} nesta página
                    </span>
                    <nav
                      aria-label="Paginação de visitas"
                      className="flex items-center gap-1"
                    >
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Página anterior"
                        disabled={page <= 1}
                        onClick={() => void setPage(page - 1)}
                      >
                        <HugeiconsIcon icon={ArrowLeft01Icon} />
                      </Button>
                      <span className="px-1 text-xs">
                        <span className="sr-only">Página </span>
                        {formatNumber(page)} / {formatNumber(pageCount)}
                      </span>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Próxima página"
                        disabled={!hasNextPage}
                        onClick={() => void setPage(page + 1)}
                      >
                        <HugeiconsIcon icon={ArrowRight01Icon} />
                      </Button>
                    </nav>
                  </>
                ) : (
                  <ListPagination
                    page={page}
                    pageSize={VISITS_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={(next) => void setPage(next)}
                    itemLabel="visitas"
                    label="Paginação de visitas"
                  />
                )}
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
    </PageContainer>
  )
}
