import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  Calendar03Icon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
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
  type ListFilterItem,
} from '@calibra-facil/ui/list-frame'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { useDashboardContextState } from '@/contexts/dashboard-context'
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
import { formatCalendarDate, pluralize } from '@calibra-facil/shared/format'
import type { ReactNode } from 'react'

const JOBS_PAGE_SIZE = 20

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

const DUE_LABEL: Record<JobsListDue, string> = {
  overdue: 'Atrasadas',
  soon: 'Vencem em 7 dias',
}

type StatusFilterValue = JobsListStatus | 'all'

/** Filter labels name the rows ("Aprovadas"), not one job's state ("Aprovado"). */
const FILTER_LABEL: Record<JobsListStatus, string> = {
  DRAFT: 'Rascunhos',
  IN_PROGRESS: 'Em execução',
  REVIEW: 'Em revisão',
  GENERATING_PDF: 'Gerando PDF',
  RENDER_FAILED: 'Falha na emissão',
  APPROVED: 'Aprovadas',
  REJECTED: 'Rejeitadas',
  CANCELED: 'Canceladas',
}

export function JobsListPage() {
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
    parseAsStringLiteral([...JOBS_LIST_STATUSES, '']).withDefault(''),
  )
  const [dueFilter, setDueFilter] = useQueryState(
    'due',
    parseAsStringLiteral([...JOBS_LIST_DUE_FILTERS, '']).withDefault(''),
  )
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

  const enabled = !isContextSwitching
  const { data, isPlaceholderData, error, refetch, isFetching } =
    useJobsListData({
      activeOrganizationId,
      enabled,
      page: urlPage,
      search: committedSearch,
      statusFilter,
      due,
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
  const openJob = (job: Job) =>
    navigate({ to: '/dashboard/jobs/$id', params: { id: jobRouteId(job) } })

  const countItem = (value: StatusFilterValue, label: string) => ({
    value,
    label,
    count: counts[value],
  })
  const statusItems: ListFilterItem<StatusFilterValue>[] = [
    countItem('all', 'Todas'),
    ...PRIMARY_STATUSES.map((status) =>
      countItem(status, FILTER_LABEL[status]),
    ),
    // A status from the menu joins the segments while it is the filter.
    ...SECONDARY_STATUSES.filter((status) => status === statusFilter).map(
      (status) => countItem(status, FILTER_LABEL[status]),
    ),
  ]

  // The header names what needs someone; each fact shows only its rows.
  const headerMeta: PageMetaItem[] = []
  if (attention) {
    if (attention.overdue > 0 && dueFilterAvailable) {
      headerMeta.push({
        id: 'overdue',
        tone: 'critical',
        label: (
          <MetaFilterButton onClick={() => showOnly({ due: 'overdue' })}>
            {pluralize(attention.overdue, 'atrasada', 'atrasadas')}
          </MetaFilterButton>
        ),
      })
    }
    if (attention.inReview > 0) {
      headerMeta.push({
        id: 'review',
        tone: 'warning',
        label: (
          <MetaFilterButton onClick={() => showOnly({ status: 'REVIEW' })}>
            {attention.inReview} aguardando revisão
          </MetaFilterButton>
        ),
      })
    }
    if (attention.renderFailed > 0) {
      headerMeta.push({
        id: 'render-failed',
        tone: 'critical',
        label: (
          <MetaFilterButton
            onClick={() => showOnly({ status: 'RENDER_FAILED' })}
          >
            {attention.renderFailed} com falha na emissão
          </MetaFilterButton>
        ),
      })
    }
    if (headerMeta.length === 0) {
      headerMeta.push({
        id: 'clear',
        label: 'Nada atrasado nem aguardando revisão',
      })
    }
  }

  const header = (
    <PageHeader
      title="Calibrações"
      description={
        headerMeta.length > 0
          ? undefined
          : 'Ordens de calibração, da execução à emissão do certificado.'
      }
      meta={headerMeta.length > 0 ? headerMeta : undefined}
      primaryAction={
        <Button render={<Link to="/dashboard/jobs/new" />}>
          <HugeiconsIcon icon={PlusSignIcon} />
          Nova calibração
        </Button>
      }
    />
  )

  if (isContextSwitching) {
    return (
      <PageContainer width="wide">
        {header}
        <ListSkeleton />
      </PageContainer>
    )
  }

  if (error) {
    return (
      <PageContainer width="wide">
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar as calibrações</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button
              variant="outline"
              size="sm"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const filtered = Boolean(committedSearch || statusFilter || due)
  const empty = !isLoading && rows.length === 0

  return (
    <PageContainer width="wide">
      {urlSync}
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={
              desktop
                ? 'Buscar por número, cliente, instrumento ou nº de série…'
                : 'Buscar por número ou certificado…'
            }
          />
          <ListFilterTabs
            value={statusFilter || 'all'}
            onValueChange={changeStatus}
            items={statusItems}
          />
          <ListToolbarEnd>
            <Menu
              onOpenChange={(open) => {
                if (open) setFiltersMenuOpened(true)
              }}
            >
              <MenuTrigger
                render={
                  <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                      due && 'border-current/24',
                      due === 'overdue' && STATUS_TONE.critical.text,
                      due === 'soon' && STATUS_TONE.warning.text,
                    )}
                  />
                }
              >
                <HugeiconsIcon icon={Calendar03Icon} />
                {due ? DUE_LABEL[due] : 'Filtros'}
                <HugeiconsIcon icon={ArrowDown01Icon} className="opacity-72" />
              </MenuTrigger>
              <MenuPopup align="end" className="min-w-56">
                {dueFilterAvailable ? (
                  <>
                    <MenuGroup>
                      <MenuGroupLabel>Prazo</MenuGroupLabel>
                      <MenuRadioGroup value={due} onValueChange={changeDue}>
                        <MenuRadioItem value="">Qualquer prazo</MenuRadioItem>
                        {JOBS_LIST_DUE_FILTERS.map((option) => (
                          <MenuRadioItem key={option} value={option}>
                            {DUE_LABEL[option]}
                          </MenuRadioItem>
                        ))}
                      </MenuRadioGroup>
                    </MenuGroup>
                    <MenuSeparator />
                  </>
                ) : null}
                <MenuGroup>
                  <MenuGroupLabel>Mais status</MenuGroupLabel>
                  <MenuRadioGroup
                    value={statusFilter}
                    onValueChange={(value) => {
                      const next = SECONDARY_STATUSES.find(
                        (status) => status === value,
                      )
                      if (next) changeStatus(next)
                    }}
                  >
                    {SECONDARY_STATUSES.map((status) => (
                      <MenuRadioItem key={status} value={status}>
                        <span className="flex-1">{FILTER_LABEL[status]}</span>
                        {counts[status] !== undefined ? (
                          <span className="text-muted-foreground text-xs tabular-nums">
                            {counts[status]}
                          </span>
                        ) : null}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuGroup>
              </MenuPopup>
            </Menu>
          </ListToolbarEnd>
        </ListToolbar>

        {empty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title="Nenhum resultado"
                description="Nenhuma calibração combina com a busca e os filtros aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title="Nenhuma calibração ainda"
                description="Abra uma calibração para um instrumento de cliente; ela segue da execução à emissão do certificado."
                actions={
                  <Button render={<Link to="/dashboard/jobs/new" />}>
                    <HugeiconsIcon icon={PlusSignIcon} />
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
                columns={jobsColumns}
                data={rows}
                isLoading={isLoading}
                onRowClick={openJob}
                itemName="calibrações"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton rows={5} label="Carregando calibrações" />
              ) : (
                <StackedRows label="Calibrações">
                  {rows.map((job) => (
                    <JobStackedRow key={job.id} job={job} />
                  ))}
                </StackedRows>
              )}
            </div>
            {!isLoading && total > 0 ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={JOBS_PAGE_SIZE}
                  total={total}
                  onPageChange={(next) => void setPage(next)}
                  itemLabel="calibrações"
                  label="Paginação de calibrações"
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
    </PageContainer>
  )
}

/** A header fact that narrows the list to what it counts. */
function MetaFilterButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
    >
      {children}
    </button>
  )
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
      subtitle={
        <>
          {job.assetName || 'Instrumento sem nome'}
          {job.assetTag ? (
            <span className="ms-1.5 font-mono text-xs">{job.assetTag}</span>
          ) : null}
        </>
      }
      facts={[
        job.customerName || 'Cliente não informado',
        job.technicianName ?? 'Sem técnico',
        <>
          {job.dueDate
            ? `Prazo ${formatCalendarDate(job.dueDate, 'date')}`
            : 'Sem prazo'}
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

function ListSkeleton() {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-muted/72 p-1">
      <div className="flex gap-2 px-1 pt-1 pb-2">
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-8 w-96 max-md:hidden" />
      </div>
      <div className="flex flex-col gap-px overflow-hidden rounded-xl border bg-card">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex items-center gap-6 px-4 py-3.5">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="h-4 w-24 max-md:hidden" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
        ))}
      </div>
    </div>
  )
}
