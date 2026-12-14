import { Link, useNavigate } from '@tanstack/react-router'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { lazy, Suspense, useRef, useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { CalendarClockIcon, PlusIcon, UserRoundIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { JOB_STATUS, type JobStatus } from '@calibra-facil/schemas'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { Button } from '@calibra-facil/ui/button'
import { DataTable, type DataTableGroup } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  FilterBar,
  FilterMenuButton,
  HiddenByFilters,
  type FilterProperty,
} from '@calibra-facil/ui/filter-bar'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { TableState } from '@calibra-facil/ui/table'
import { cn } from '@calibra-facil/ui/utils'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { useSession } from '@calibra-facil/auth/client'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ListErrorState } from '@/components/list/list-states'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  listShortcutHint,
  useListShortcuts,
} from '@/components/list/list-shortcuts'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import {
  LIST_DISPLAY_KEYS,
  groupRows,
  useListDisplay,
  visibleRowsOf,
} from '@/components/list/use-list-display'
import { useListPeek } from '@/components/list/use-list-peek'
import { rememberRecordQueue } from '@/lib/record-queue'
import { JOB_RECORD_QUEUE } from './record-queue-kind'
import { useListSelection } from '@/components/list/use-list-selection'
import { useSavedViews } from '@/components/list/use-saved-views'
import { recordRouteId } from '@/lib/route-identifiers'
import {
  technicianIdForScope,
  type TechnicianScope,
} from '@/lib/technician-scope'
import { isDesktopRuntime } from '@/runtime/desktop'
import { IconTile } from '@/shared/icon-tile'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { JobsViewSwitch } from '@/features/jobs/board/jobs-view-switch'
import type { JobsView } from '@/features/jobs/board/board-search'
import { jobsColumns } from '@/features/jobs/components/columns'
import {
  JobPeek,
  jobPeekQueryOptions,
} from '@/features/jobs/components/job-peek'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { JobsBulkActions } from '@/features/jobs/components/jobs-bulk-actions'
import { jobDueSignal } from '@/features/jobs/due-signal'
import {
  JOBS_LIST_DUE_FILTERS,
  JOBS_LIST_STATUSES,
  type Job,
  type JobsListDue,
  type JobsListStatus,
} from '@/features/jobs/types'
import { useJobsAttention } from '@/features/jobs/use-jobs-attention'
import { useJobsListData } from '@/features/jobs/use-jobs-list-data'
import {
  jobCountQueryOptions,
  useJobStatusCounts,
} from '@/features/jobs/use-job-status-counts'

const JobsBoardPage = lazy(() =>
  import('@/features/jobs/board/jobs-board-page').then((module) => ({
    default: module.JobsBoardPage,
  })),
)

const JOBS_PAGE_SIZE = 25
const JOBS_GROUPED_PAGE_SIZE = 100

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

const STATUS_GROUP_ORDER = [
  'RENDER_FAILED',
  'REJECTED',
  'REVIEW',
  'IN_PROGRESS',
  'DRAFT',
  'GENERATING_PDF',
  'APPROVED',
  'SUPERSEDED',
  'CANCELED',
] as const satisfies readonly JobStatus[]

const DUE_LABEL: Record<JobsListDue, MessageDescriptor> = {
  overdue: msg`Atrasadas`,
  soon: msg`Vencem em 7 dias`,
}

const JOB_GROUPINGS = ['status', 'due', 'technician'] as const
type JobGrouping = (typeof JOB_GROUPINGS)[number]

const JOB_PROPERTIES = [
  'assetName',
  'serviceName',
  'technicianName',
  'dueDate',
] as const

type StatusFilterValue = JobsListStatus | 'all'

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

type DueBucket = 'overdue' | 'week' | 'later' | 'none'

function dueBucketOf(job: Job): DueBucket {
  const signal = jobDueSignal(job)
  if (signal === null) {
    const open = job.status === 'DRAFT' || job.status === 'IN_PROGRESS'
    if (!open || !job.dueDate) return 'none'
    return 'later'
  }
  if (signal.tone === 'critical') return 'overdue'
  return 'week'
}

function jobGroups(
  rows: ReadonlyArray<Job>,
  grouping: JobGrouping,
): DataTableGroup<Job>[] {
  if (grouping === 'status') {
    return groupRows(
      rows,
      (job) => job.status,
      STATUS_GROUP_ORDER.map((status) => ({
        id: status,
        label: JOB_STATUS.label(status),
        leading: (
          <StatusGlyph
            glyph={JOB_STATUS.glyph(status)}
            tone={JOB_STATUS.tone(status)}
          />
        ),
      })),
    )
  }
  if (grouping === 'due') {
    return groupRows(rows, dueBucketOf, [
      {
        id: 'overdue',
        label: t`Atrasadas`,
        leading: <StatusGlyph glyph="failed" tone="critical" />,
      },
      {
        id: 'week',
        label: t`Vencem em 7 dias`,
        leading: <StatusGlyph glyph="waiting" tone="warning" />,
      },
      {
        id: 'later',
        label: t`Prazo depois`,
        leading: <StatusGlyph glyph="open" tone="neutral" />,
      },
      {
        id: 'none',
        label: t`Sem prazo pendente`,
        leading: <StatusGlyph glyph="planned" tone="neutral" />,
      },
    ])
  }
  const names = new Map<string, string>()
  for (const job of rows) {
    names.set(job.technicianId ?? '', job.technicianName ?? '')
  }
  const specs = [...names.entries()]
    .sort(([aId, a], [bId, b]) =>
      aId === '' ? 1 : bId === '' ? -1 : a.localeCompare(b),
    )
    .map(([id, name]) => ({
      id,
      label: id === '' ? t`Sem técnico` : name,
      leading: (
        <UserRoundIcon aria-hidden className="size-3.5 text-muted-foreground" />
      ),
    }))
  return groupRows(rows, (job) => job.technicianId ?? '', specs)
}

export function JobsListPage({
  technician,
}: {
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
  const [, setTechnicianParam] = useQueryState('technician')
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const searchInput = useRef<HTMLInputElement>(null)
  const committedSearch = search.trim()
  const desktop = isDesktopRuntime()
  const dueFilterAvailable = !desktop
  const due = dueFilterAvailable ? dueFilter : ''
  const [filtersMenuOpened, setFiltersMenuOpened] = useState(false)
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)
  const [filterCountsWanted, setFilterCountsWanted] = useState(false)

  const display = useListDisplay<JobGrouping>({
    groupings: JOB_GROUPINGS,
    properties: JOB_PROPERTIES,
  })
  const grouped = display.group !== 'none'
  const pageSize = grouped ? JOBS_GROUPED_PAGE_SIZE : JOBS_PAGE_SIZE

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
      ...(grouped ? { limit: JOBS_GROUPED_PAGE_SIZE } : {}),
    })
  const total = data?.pagination.total ?? 0
  const rows = data?.data ?? []
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: (next) => void setPage(next),
  })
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

  const organizationId = activeOrganizationId ?? 'no-org'
  const narrowed = Boolean(due || technician)
  const unfiltered = useQuery({
    ...jobCountQueryOptions({
      organizationId,
      search: committedSearch,
      statusFilter,
      due: '',
    }),
    enabled: enabled && narrowed && Boolean(activeOrganizationId),
  })
  const dueCounts = useQueries({
    queries: JOBS_LIST_DUE_FILTERS.map((option) => ({
      ...jobCountQueryOptions({
        organizationId,
        search: committedSearch,
        statusFilter,
        due: option,
        ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
      }),
      enabled:
        enabled &&
        filterCountsWanted &&
        dueFilterAvailable &&
        Boolean(activeOrganizationId),
    })),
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
    void setDueFilter('')
    void setTechnicianParam(null)
    void setPage(1)
  }
  const clearAll = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    clearFilters()
  }
  const showOnly = (filter: { status?: JobsListStatus; due?: JobsListDue }) => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter(filter.status ?? '')
    void setDueFilter(filter.due ?? '')
    void setPage(1)
  }
  const groups =
    display.group === 'none' ? undefined : jobGroups(rows, display.group)
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const queueLabel = statusFilter
    ? i18n._(FILTER_LABEL[statusFilter])
    : dueFilter
      ? i18n._(DUE_LABEL[dueFilter])
      : t`Calibrações`
  const openJob = (id: string) => {
    rememberRecordQueue({
      kind: JOB_RECORD_QUEUE,
      label: queueLabel,
      ids: visibleRows.map(recordRouteId),
    })
    return navigate({ to: '/dashboard/jobs/$id', params: { id } })
  }
  const selection = useListSelection({
    rows: visibleRows,
    getId: recordRouteId,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    getId: recordRouteId,
    label: t`Calibrações`,
    onOpenRecord: openJob,
    prefetch: (id) => void queryClient.prefetchQuery(jobPeekQueryOptions(id)),
    onToggleSelect: (id) => selection.toggle(id),
  })
  useListShortcuts({
    onFilter: () => {
      setFilterCountsWanted(true)
      setFilterMenuOpen(true)
    },
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })

  const savedViews = useSavedViews({
    listKey: 'jobs',
    keys: ['status', 'query', 'due', 'technician', ...LIST_DISPLAY_KEYS],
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

  const filterProperties: FilterProperty[] = [
    ...(dueFilterAvailable
      ? [
          {
            id: 'due',
            label: t`Prazo`,
            icon: CalendarClockIcon,
            onOpen: () => setFilterCountsWanted(true),
            options: JOBS_LIST_DUE_FILTERS.map((option, index) => ({
              value: option,
              label: i18n._(DUE_LABEL[option]),
              leading: (
                <StatusGlyph
                  glyph={option === 'overdue' ? 'failed' : 'waiting'}
                  tone={option === 'overdue' ? 'critical' : 'warning'}
                />
              ),
              count: dueCounts[index]?.data,
            })),
          },
        ]
      : []),
    {
      id: 'technician',
      label: t`Técnico`,
      icon: UserRoundIcon,
      options: [{ value: 'me', label: t`Atribuídas a mim` }],
    },
  ]
  const filterValues = {
    due: due ? [due] : [],
    technician: technician ? ['me'] : [],
  }
  const changeFilter = (id: string, values: ReadonlyArray<string>) => {
    const next = values.at(-1) ?? ''
    if (id === 'due') changeDue(next)
    if (id === 'technician') {
      void setTechnicianParam(next === 'me' ? 'me' : null)
      void setPage(1)
    }
  }
  const activeFilterCount =
    filterValues.due.length + filterValues.technician.length

  const facts: ListFact[] = []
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

  const filtered = Boolean(committedSearch || statusFilter || narrowed)
  const loading = isLoading || isContextSwitching
  const empty = !loading && rows.length === 0
  const hiddenCount =
    narrowed && unfiltered.data !== undefined && settled
      ? Math.max(0, unfiltered.data - total)
      : 0
  const hiddenMessage = plural(hiddenCount, {
    0: 'Nenhuma calibração oculta pelos filtros',
    one: '# calibração oculta pelos filtros',
    other: '# calibrações ocultas pelos filtros',
  })
  const selectedCount = selection.count

  return (
    <PageContainer width="wide">
      {urlSync}
      {header}
      <ListFrame>
        <ListToolbar className="gap-1.5">
          <ListSearch
            inputRef={searchInput}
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
            personal={savedViews}
          />
          <ListToolbarEnd className="gap-1.5">
            <FilterMenuButton
              activeCount={activeFilterCount}
              properties={filterProperties}
              values={filterValues}
              onChange={changeFilter}
              open={filterMenuOpen}
              onOpenChange={(open) => {
                if (open) setFilterCountsWanted(true)
                setFilterMenuOpen(open)
              }}
              shortcut={listShortcutHint('filter')}
            />
            <ListDisplayOptions
              layout={
                <JobsViewSwitch value="list" onValueChange={onViewChange} />
              }
              groupings={[
                { value: 'status', label: t`Status` },
                { value: 'due', label: t`Prazo` },
                { value: 'technician', label: t`Técnico` },
              ]}
              group={display.group}
              onGroupChange={display.setGroup}
              properties={[
                { id: 'jobId', label: t`Calibração`, locked: true },
                { id: 'assetName', label: t`Instrumento e cliente` },
                { id: 'serviceName', label: t`Serviço` },
                { id: 'technicianName', label: t`Técnico` },
                { id: 'dueDate', label: t`Prazo` },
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
          onClearAll={clearFilters}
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
                title={t`Nenhuma calibração com estes filtros`}
                description={
                  hiddenCount > 0
                    ? hiddenMessage
                    : t`Nada combina com a busca e os filtros aplicados.`
                }
                primaryAction={{
                  label: <Trans>Limpar filtros</Trans>,
                  onClick: clearAll,
                }}
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title={t`Nenhuma calibração ainda`}
                description={t`Abra uma calibração para um instrumento de cliente; ela segue da execução à emissão do certificado.`}
                primaryAction={{
                  label: (
                    <>
                      <PlusIcon />
                      <Trans>Nova calibração</Trans>
                    </>
                  ),
                  render: <Link to="/dashboard/jobs/new" />,
                }}
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block" ref={bindList}>
              <DataTable
                columns={jobsColumns}
                data={rows}
                groups={groups}
                collapsedGroups={display.collapsed}
                onToggleGroup={display.toggleGroup}
                columnVisibility={display.columnVisibility}
                selection={selection.tableSelection(
                  (job) => t`Selecionar ${job.jobId}`,
                )}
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
                  {visibleRows.map((job) => (
                    <JobStackedRow key={job.id} job={job} />
                  ))}
                </StackedRows>
              )}
            </div>
            {!loading && hiddenCount > 0 ? (
              <HiddenByFilters message={hiddenMessage} onClear={clearFilters} />
            ) : null}
            {!loading && total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={pageSize}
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
      <BulkActionBar
        count={selectedCount}
        label={plural(selectedCount, {
          0: 'Nenhuma selecionada',
          one: '# selecionada',
          other: '# selecionadas',
        })}
        onClear={selection.clear}
      >
        <JobsBulkActions
          selected={selection.selectedRows}
          onKeepOnly={selection.keepOnly}
        />
      </BulkActionBar>
      <JobPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((job) => recordRouteId(job) === shownId)}
      />
    </PageContainer>
  )
}

function dueDateText(dueDate: string) {
  const date = formatCalendarDate(dueDate, 'date')
  return t`Prazo ${date}`
}

function JobStackedRow({ job }: { job: Job }) {
  const signal = jobDueSignal(job)
  return (
    <StackedRow
      link={(props) => (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: recordRouteId(job) }}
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
