import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { PlusIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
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
import {
  MenuGroup,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
} from '@calibra-facil/ui/menu'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ListErrorState } from '@/components/list/list-states'
import { jobRouteId } from '@/lib/route-identifiers'
import { isDesktopRuntime } from '@/runtime/desktop'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import {
  JOBS_LIST_DUE_FILTERS,
  JOBS_LIST_STATUSES,
  type Job,
  type JobsListDue,
  type JobsListStatus,
} from '@/features/jobs/types'
import { useJobsListData } from '@/features/jobs/use-jobs-list-data'
import { useJobStatusCounts } from '@/features/jobs/use-job-status-counts'
import { useJobsAttention } from '@/features/jobs/use-jobs-attention'
import { jobDueSignal } from '@/features/jobs/due-signal'
import { jobsColumns } from '@/features/jobs/components/columns'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { useSession } from '@calibra-facil/auth/client'
import {
  technicianIdForScope,
  type TechnicianScope,
} from '@/lib/technician-scope'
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
import { useListPeek } from '@/components/list/use-list-peek'
import { usePersonalViews } from '@/components/list/use-personal-views'
import {
  JobPeek,
  jobPeekQueryOptions,
} from '@/features/jobs/components/job-peek'
import { JobsViewSwitch } from '@/features/jobs/board/jobs-view-switch'
import type { JobsView } from '@/features/jobs/board/board-search'

// The pipeline board (`?view=board`, spec §3.2) loads only when chosen.
const JobsBoardPage = lazy(() =>
  import('@/features/jobs/board/jobs-board-page').then((module) => ({
    default: module.JobsBoardPage,
  })),
)

const JOBS_PAGE_SIZE = 25

/**
 * The statuses with their own segment, in lifecycle order. The rest
 * (rendering, render failure, cancelled) live in the "Mais status" menu and
 * join the segments while one of them is the active filter.
 */
const PRIMARY_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'REJECTED',
  'APPROVED',
] as const satisfies readonly JobsListStatus[]

const SECONDARY_STATUSES = JOBS_LIST_STATUSES.filter(
  (status) => !PRIMARY_STATUSES.some((primary) => primary === status),
)

const DUE_LABEL: Record<JobsListDue, MessageDescriptor> = {
  overdue: msg`Atrasadas`,
  soon: msg`Vencem em 7 dias`,
}

type StatusFilterValue = JobsListStatus | 'all'

/**
 * View labels name the rows ("Aprovadas"), the badge one calibração's state
 * ("Aprovada"): both feminine, agreeing with the noun. The views panel uses
 * the same words (REJECTED is "Devolvidas" there and here).
 */
const FILTER_LABEL: Record<JobsListStatus, MessageDescriptor> = {
  DRAFT: msg`Rascunhos`,
  IN_PROGRESS: msg`Em execução`,
  REVIEW: msg`Em revisão`,
  GENERATING_PDF: msg`Gerando PDF`,
  RENDER_FAILED: msg`Falha na emissão`,
  APPROVED: msg`Aprovadas`,
  REJECTED: msg`Devolvidas`,
  CANCELED: msg`Canceladas`,
}

/**
 * The calibrations page: the list, or the pipeline board with `?view=board`
 * ("Lista · Quadro" in the toolbar). Switching drops what only the other
 * view reads (the list's status tab and page, the board's grouping) and the
 * open peek.
 */
export function JobsListPage({
  technician,
}: {
  /** `me`: only the jobs assigned to the signed-in user (the route's validated `?technician=`). */
  technician?: TechnicianScope
} = {}) {
  const [view, setView] = useQueryState('view', parseAsStringLiteral(['board']))
  const [, setStatus] = useQueryState('status')
  const [, setPage] = useQueryState('page')
  const [, setGroup] = useQueryState('group')
  const [, setPeek] = useQueryState('peek')
  const changeView = (next: JobsView) => {
    if ((view ?? 'list') === next) return
    void setPeek(null)
    if (next === 'board') {
      void setStatus(null)
      void setPage(null)
      void setView('board')
    } else {
      void setGroup(null)
      void setView(null)
    }
  }
  if (view === 'board') {
    return (
      <Suspense
        fallback={
          <PageContainer width="wide">
            <Skeleton className="h-9 w-72" />
            <Skeleton className="h-96 w-full rounded-2xl" />
          </PageContainer>
        }
      >
        <JobsBoardPage technician={technician} onViewChange={changeView} />
      </Suspense>
    )
  }
  return <JobsList technician={technician} onViewChange={changeView} />
}

function JobsList({
  technician,
  onViewChange,
}: {
  technician?: TechnicianScope
  onViewChange: (view: JobsView) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const scope = technicianIdForScope(technician, session?.user.id)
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
    parseAsStringLiteral([...JOBS_LIST_STATUSES, '']).withDefault(''),
  )
  const [dueFilter, setDueFilter] = useQueryState(
    'due',
    parseAsStringLiteral([...JOBS_LIST_DUE_FILTERS, '']).withDefault(''),
  )
  // Written only to drop the scope; the value itself comes from the route.
  const [, setTechnicianParam] = useQueryState('technician')
  // The box follows the keys; the list and its counts follow the committed
  // (URL) value, which trails the last key by the debounce.
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const committedSearch = search.trim()
  // The desktop reads the list from its local store, which has no due
  // filter (and searches other columns): the control is a cloud feature.
  const desktop = isDesktopRuntime()
  const dueFilterAvailable = !desktop
  const due = dueFilterAvailable ? dueFilter : ''
  // The rarer statuses are counted only once someone opens the menu that
  // lists them.
  const [filtersMenuOpened, setFiltersMenuOpened] = useState(false)

  // A scoped list waits for the session rather than flash everyone's jobs.
  const enabled = !isContextSwitching && scope.ready
  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useJobsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      search: committedSearch,
      statusFilter,
      due,
      ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
    })
  const total = data?.pagination.total ?? 0
  const rows = data?.data ?? []
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize: JOBS_PAGE_SIZE,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) => void setPage(next),
  })
  // Only a real answer to the current request: a placeholder carries another
  // query's total.
  const settled = data !== undefined && !isPlaceholderData
  const { attention, pending: attentionPending } = useJobsAttention({
    enabled,
  })
  const counts = useJobStatusCounts({
    activeOrganizationId,
    enabled,
    search: committedSearch,
    due,
    listStatus: statusFilter,
    listTotal: settled ? total : undefined,
    breakdown:
      attention?.breakdown ?? (attentionPending ? 'pending' : undefined),
    rare: SECONDARY_STATUSES,
    includeRare: filtersMenuOpened,
    ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
  })

  const changeStatus = (value: StatusFilterValue) => {
    void setStatusFilter(value === 'all' ? '' : value)
    void setPage(1)
  }
  const changeDue = (value: string) => {
    const next = JOBS_LIST_DUE_FILTERS.find((option) => option === value)
    void setDueFilter(next ?? '')
    void setPage(1)
  }
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setDueFilter('')
    void setTechnicianParam(null)
    void setPage(1)
  }
  const clearTechnician = () => {
    void setTechnicianParam(null)
    void setPage(1)
  }
  // A header fact shows exactly what it counts: its own filter, nothing the
  // list was narrowed by before.
  const showOnly = (filter: { status?: JobsListStatus; due?: JobsListDue }) => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter(filter.status ?? '')
    void setDueFilter(filter.due ?? '')
    void setPage(1)
  }
  const openJob = (id: string) =>
    navigate({ to: '/dashboard/jobs/$id', params: { id } })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows,
    getId: jobRouteId,
    label: t`Calibrações`,
    onOpenRecord: openJob,
    prefetch: (id) => void queryClient.prefetchQuery(jobPeekQueryOptions(id)),
  })

  const personalViews = usePersonalViews({
    listKey: 'jobs',
    keys: ['status', 'query', 'due', 'technician'],
    tabKey: 'status',
  })

  const view = (value: StatusFilterValue, label: string) => ({
    value,
    label,
    count: counts[value],
  })
  const views: SavedView<StatusFilterValue>[] = [
    view('all', t`Todas`),
    ...PRIMARY_STATUSES.map((status) =>
      view(status, i18n._(FILTER_LABEL[status])),
    ),
  ]
  const moreViews: SavedView<StatusFilterValue>[] = SECONDARY_STATUSES.map(
    (status) => view(status, i18n._(FILTER_LABEL[status])),
  )

  // The applied filters beyond the view and the search, each removable.
  const chips: FilterChip[] = []
  if (technician) {
    chips.push({
      id: 'technician',
      label: t`Atribuídas a mim`,
      text: t`Atribuídas a mim`,
      onRemove: clearTechnician,
    })
  }
  if (due) {
    chips.push({
      id: 'due',
      label: i18n._(DUE_LABEL[due]),
      text: i18n._(DUE_LABEL[due]),
      onRemove: () => changeDue(''),
    })
  }

  // The header names what needs someone; each fact shows only its rows.
  const facts: ListFact[] = []
  // The facts count the whole lab: a list scoped to one technician leaves
  // them out rather than mix two scopes in one header.
  if (attention && !technician) {
    if (attention.overdue > 0 && dueFilterAvailable) {
      facts.push({
        id: 'overdue',
        tone: 'critical',
        label: plural(
          { count: attention.overdue },
          {
            0: '0 atrasadas',
            one: '# atrasada',
            other: '# atrasadas',
          },
        ),
        onSelect: () => showOnly({ due: 'overdue' }),
      })
    }
    if (attention.inReview > 0) {
      const inReview = attention.inReview
      facts.push({
        id: 'review',
        tone: 'warning',
        label: t`${inReview} aguardando revisão`,
        onSelect: () => showOnly({ status: 'REVIEW' }),
      })
    }
    if (attention.renderFailed > 0) {
      const renderFailed = attention.renderFailed
      facts.push({
        id: 'render-failed',
        tone: 'critical',
        label: t`${renderFailed} com falha na emissão`,
        onSelect: () => showOnly({ status: 'RENDER_FAILED' }),
      })
    }
    if (facts.length === 0) {
      facts.push({
        id: 'clear',
        label: t`Nada atrasado nem aguardando revisão`,
      })
    }
  }

  const header = (
    <ListHeader
      title={t`Calibrações`}
      media={<IconTile icon={CalibrationIcon} />}
      facts={facts}
      updatedAt={settled ? dataUpdatedAt : undefined}
      description={
        technician
          ? t`Calibrações atribuídas a você.`
          : t`Da execução à emissão do certificado.`
      }
      primaryAction={
        <Button render={<Link to="/dashboard/jobs/new" />}>
          <PlusIcon />
          <Trans>Nova calibração</Trans>
        </Button>
      }
    />
  )

  const filterMenu = (
    <MenuGroup>
      <MenuGroupLabel>
        <Trans>Prazo</Trans>
      </MenuGroupLabel>
      <MenuRadioGroup value={due} onValueChange={changeDue}>
        <MenuRadioItem value="">
          <Trans>Qualquer prazo</Trans>
        </MenuRadioItem>
        {JOBS_LIST_DUE_FILTERS.map((option) => (
          <MenuRadioItem key={option} value={option}>
            {i18n._(DUE_LABEL[option])}
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </MenuGroup>
  )

  const filtered = Boolean(committedSearch || statusFilter || due || technician)
  // A switch of laboratory shows the table's own skeleton, not the last
  // laboratory's rows.
  const loading = isLoading || isContextSwitching
  const empty = !loading && rows.length === 0

  return (
    <PageContainer width="wide">
      {urlSync}
      {header}
      <ListFrame>
        {/* One row at 1440 with the views panel open: a narrower search, the
            filter as an icon (in the chips row once filters apply), "Salvar
            visão" as an icon and only once the list is narrowed. */}
        <ListToolbar className="gap-1.5">
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={
              desktop
                ? t`Buscar por número, cliente, instrumento ou nº de série…`
                : t`Nº ou certificado…`
            }
            aria-label={
              desktop
                ? t`Buscar por número, cliente, instrumento ou nº de série`
                : t`Buscar por número ou certificado`
            }
            className="sm:w-44"
          />
          <SavedViewTabs
            value={statusFilter || 'all'}
            onValueChange={changeStatus}
            views={views}
            moreViews={moreViews}
            onMoreOpen={() => setFiltersMenuOpened(true)}
            label={t`Filtrar por status`}
            personal={personalViews}
          />
          <JobsViewSwitch value="list" onValueChange={onViewChange} />
          {/* With filters applied, "+ Filtro" in the chips row opens the
              same menu, so the toolbar keeps its row. */}
          {dueFilterAvailable && chips.length === 0 ? (
            <ListToolbarEnd>
              <ListFilterMenu activeCount={due ? 1 : 0} compact>
                {filterMenu}
              </ListFilterMenu>
            </ListToolbarEnd>
          ) : null}
        </ListToolbar>
        <FilterChips
          chips={chips}
          onClearAll={clearFilters}
          filterMenu={dueFilterAvailable ? filterMenu : undefined}
        />

        {error && !isContextSwitching ? (
          <ListErrorState
            title={t`Não foi possível carregar as calibrações`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : empty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhuma calibração combina com a busca e os filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    <Trans>Limpar filtros</Trans>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title={t`Nenhuma calibração ainda`}
                description={t`Abra uma calibração para um instrumento de cliente; ela segue da execução à emissão do certificado.`}
                actions={
                  <Button render={<Link to="/dashboard/jobs/new" />}>
                    <PlusIcon />
                    <Trans>Nova calibração</Trans>
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={jobsColumns}
                data={rows}
                isLoading={loading}
                density="rich"
                getRowProps={getRowProps}
                itemName={t`calibrações`}
              />
            </div>
            <div className="md:hidden">
              {loading ? (
                <StackedRowsSkeleton
                  rows={5}
                  label={t`Carregando calibrações`}
                />
              ) : (
                <StackedRows label={t`Calibrações`}>
                  {rows.map((job) => (
                    <JobStackedRow key={job.id} job={job} />
                  ))}
                </StackedRows>
              )}
            </div>
            {!loading && total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={JOBS_PAGE_SIZE}
                  total={total}
                  onPageChange={(next) => void setPage(next)}
                  itemLabel={t`calibrações`}
                  order={t`mais recentes primeiro`}
                  label={t`Paginação de calibrações`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      <JobPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((job) => jobRouteId(job) === shownId)}
      />
    </PageContainer>
  )
}

function dueDateText(dueDate: string) {
  const date = formatCalendarDate(dueDate, 'date')
  return t`Prazo ${date}`
}

/** One job on a phone: number and status, instrument, customer, due date. */
function JobStackedRow({ job }: { job: Job }) {
  const signal = jobDueSignal(job)
  return (
    <StackedRow
      link={(props) => (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: jobRouteId(job) }}
          {...props}
        />
      )}
      title={
        <span className="whitespace-nowrap font-mono text-[0.8125rem] tabular-nums">
          {job.jobId}
        </span>
      }
      badge={<JobStatusBadge status={job.status} />}
      subtitle={job.assetName || t`Instrumento sem nome`}
      facts={[
        // The tag is an identifier: its own fact, never cut with the name.
        job.assetTag ? (
          <span key="tag" className="font-mono">
            {job.assetTag}
          </span>
        ) : null,
        job.customerName || t`Cliente não informado`,
        job.technicianName ?? t`Sem técnico`,
        <>
          {job.dueDate ? dueDateText(job.dueDate) : t`Sem prazo`}
          {signal ? (
            <span
              className={cn(
                signal.tone !== 'neutral' &&
                  cn('font-medium', STATUS_TONE[signal.tone].text),
              )}
            >
              {` · ${signal.label}`}
            </span>
          ) : null}
        </>,
      ]}
    />
  )
}
