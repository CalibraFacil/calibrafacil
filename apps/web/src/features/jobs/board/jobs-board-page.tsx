import { lazy, Suspense, useState, type DragEvent, type ReactNode } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { parseAsString, parseAsStringLiteral, useQueryState } from 'nuqs'
import { ChevronLeftIcon, ChevronRightIcon, PlusIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import {
  ListFrame,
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
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { useSession } from '@calibra-facil/auth/client'

import { calibraApi } from '@/utils/api'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ListErrorState } from '@/components/list/list-states'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  FilterChips,
  ListFilterMenu,
  type FilterChip,
} from '@/components/list/list-filters'
import { roleCan } from '@/components/list/peek-access'
import { useListPeek } from '@/components/list/use-list-peek'
import { useCurrentRole } from '@/hooks/use-current-role'
import { apiRouteParam, jobRouteId } from '@/lib/route-identifiers'
import {
  technicianIdForScope,
  type TechnicianScope,
} from '@/lib/technician-scope'
import { isDesktopRuntime } from '@/runtime/desktop'
import {
  describeReconcileLag,
  reconcileAfterCloudCommand,
} from '@/runtime/reconcile-cloud-command'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { IconTile } from '@/shared/icon-tile'
import {
  JobPeek,
  jobPeekQueryOptions,
} from '@/features/jobs/components/job-peek'
import { jobEventQueryKeys } from '@/features/jobs/query-effects'
import {
  JOBS_LIST_DUE_FILTERS,
  type Job,
  type JobsListDue,
} from '@/features/jobs/types'

import {
  acceptsDrop,
  approvedCountLabel,
  approvedRecently,
  BOARD_APPROVED_LIMIT,
  BOARD_COLUMNS,
  boardMove,
  cardCommand,
  edgeScrollStep,
  OPEN_BOARD_COLUMN_IDS,
  sortColumnJobs,
  technicianLanes,
  type BoardColumnId,
  type BoardMove,
} from './board-model'
import type { BoardGroup, JobsView } from './board-search'
import { BOARD_DRAG_TYPE, JobBoardCard } from './job-board-card'
import { JobsViewSwitch } from './jobs-view-switch'
import { useBoardData, type BoardColumnData } from './use-board-data'

// The submit check runs the bench's gate with the method engine: loaded on
// the first drop on "Em revisão", never with the board.
const BoardSubmitCheck = lazy(() =>
  import('./board-submit-check').then((module) => ({
    default: module.BoardSubmitCheck,
  })),
)

const DUE_LABEL: Record<JobsListDue, MessageDescriptor> = {
  overdue: msg`Atrasadas`,
  soon: msg`Vencem em 7 dias`,
}

const COLUMN_TONE: Record<BoardColumnId, SignalTone> = {
  draft: 'neutral',
  in_progress: 'info',
  review: 'warning',
  returned: 'critical',
  issuing: 'info',
  approved: 'ok',
}

type Dragging = { id: string; job: Job; lane: string | null }

/**
 * The calibration pipeline board (spec §3.2): one column per job-machine
 * state in flow order, cards that offer only the legal next command, and
 * drag-and-drop only along the edges this user may take from here (the
 * `submit` edge, through the bench's gate). Every other drop names the
 * command and snaps back; approve and reject never run from a drop. The card
 * menu is the keyboard path to the same moves; moves and refusals are
 * announced. Grouping by técnico draws one swimlane per technician with the
 * open-work count strip. A view of `/dashboard/jobs` (`?view=board`), so it
 * stays desktop-offline: it reads the local jobs and hides cloud-only
 * commands.
 */
export function JobsBoardPage({
  technician,
  onViewChange,
}: {
  technician?: TechnicianScope
  onViewChange: (view: JobsView) => void
}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const userId = session?.user.id
  const scope = technicianIdForScope(technician, userId)
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const can = roleCan(useCurrentRole())

  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [dueFilter, setDueFilter] = useQueryState(
    'due',
    parseAsStringLiteral([...JOBS_LIST_DUE_FILTERS, '']).withDefault(''),
  )
  const [group, setGroup] = useQueryState(
    'group',
    parseAsStringLiteral(['technician']),
  )
  const [, setTechnicianParam] = useQueryState('technician')
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => void setSearch(value),
  })
  // The desktop's local store has no due filter (as on the list).
  const desktop = isDesktopRuntime()
  const due = desktop ? '' : dueFilter

  const board = useBoardData({
    organizationId: activeOrganizationId,
    enabled: !isContextSwitching && scope.ready,
    filters: {
      search: search.trim(),
      due,
      ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
    },
  })

  const submitAvailability = useOperationAvailability('jobs', 'submitExecution')
  const reviewAvailability = useOperationAvailability('jobs', 'approve')
  const retryAvailability = useOperationAvailability('jobs', 'retryRender')

  // The clock the cards' ages and the approval window read, refreshed with
  // every answer (not on each render).
  const [clock, setClock] = useState(() => ({
    at: board.updatedAt,
    now: new Date(),
  }))
  if (clock.at !== board.updatedAt) {
    setClock({ at: board.updatedAt, now: new Date() })
  }
  const now = clock.now

  const columns = board.columns.map((column) => ({
    ...column,
    jobs: sortColumnJobs(
      column.id,
      column.id === 'approved'
        ? column.jobs.filter((job) => approvedRecently(job, now))
        : column.jobs,
    ),
  }))
  const [approvedOpen, setApprovedOpen] = useState(false)
  const visibleColumns = columns.filter(
    (column) => column.id !== 'approved' || approvedOpen,
  )
  const allJobs = visibleColumns.flatMap((column) => column.jobs)

  const openJob = (id: string) =>
    navigate({ to: '/dashboard/jobs/$id', params: { id } })
  const peek = useListPeek({
    rows: allJobs,
    getId: jobRouteId,
    label: t`Pipeline de calibrações`,
    onOpenRecord: openJob,
    prefetch: (id) => void queryClient.prefetchQuery(jobPeekQueryOptions(id)),
  })

  const [announcement, setAnnouncement] = useState('')
  const [dragging, setDragging] = useState<Dragging | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const [submitCheck, setSubmitCheck] = useState<{
    id: string
    code: string
  } | null>(null)
  const [submitCheckOpen, setSubmitCheckOpen] = useState(false)

  const moveFor = (job: Job, to: BoardColumnId): BoardMove =>
    boardMove({
      from: job.status,
      to,
      can,
      submitAvailable: submitAvailability.available,
      submitUnavailableReason: submitAvailability.available
        ? null
        : submitAvailability.message,
    })

  /** A drop or a menu move: the one place both go through. */
  const applyMove = (job: Job, to: BoardColumnId, laneChanged = false) => {
    const code = job.jobId
    if (laneChanged) {
      const message = t`Para trocar o técnico, use Atribuir na página da calibração.`
      toast.warning(message)
      setAnnouncement(t`${code} não foi movida. ${message}`)
      return
    }
    const move = moveFor(job, to)
    if (move.kind === 'none') return
    if (move.kind === 'refused') {
      const message = move.message
      toast.warning(message)
      setAnnouncement(t`${code} não foi movida. ${message}`)
      return
    }
    setAnnouncement(t`Verificando o envio de ${code} para revisão.`)
    setSubmitCheck({ id: jobRouteId(job), code: job.jobId })
    setSubmitCheckOpen(true)
  }

  const retry = useMutation({
    mutationFn: (id: string) =>
      calibraApi.jobs.retryRender({ params: { id: apiRouteParam(id) } }),
    onSuccess: async (_response, id) => {
      const result = await reconcileAfterCloudCommand(
        queryClient,
        jobEventQueryKeys('approved'),
      )
      const lag = describeReconcileLag(result)
      // One fact, and the work is queued: nobody has to wait on the board.
      toast.success(t`Emissão do certificado reenviada`, {
        description:
          lag ??
          t`${id} · gerando o PDF. Você pode fechar; ele aparece na calibração quando ficar pronto.`,
      })
    },
    onError: (error, id) => {
      toast.error(t`Não foi possível reenviar ${id}`, {
        description: error.message,
        action: { label: t`Tentar de novo`, onClick: () => retry.mutate(id) },
      })
    },
  })

  const laneKey = (job: Job) =>
    group === 'technician' ? (job.technicianId ?? '') : null

  const renderCard = (job: Job) => {
    const id = jobRouteId(job)
    return (
      <li key={id}>
        <JobBoardCard
          job={job}
          now={now}
          command={cardCommand(job, {
            can,
            userId,
            reviewAvailable: reviewAvailability.available,
            retryAvailable: retryAvailability.available,
          })}
          selected={peek.peekId === id}
          dragging={dragging?.id === id}
          retrying={retry.isPending && retry.variables === id}
          onPeek={() => peek.openPeek(id)}
          onDragStart={() => {
            setDragging({ id, job, lane: laneKey(job) })
            const code = job.jobId
            setAnnouncement(
              t`${code} em movimento. Só a coluna Em revisão aceita esta calibração quando ela está em rascunho ou em execução.`,
            )
          }}
          onDragEnd={() => {
            setDragging(null)
            setDropTarget(null)
          }}
          onMove={(to) => applyMove(job, to)}
          onRetry={() => retry.mutate(id)}
        />
      </li>
    )
  }

  /** Drop-zone handlers of one column (in one lane, when grouped). */
  const dropZone = (columnId: BoardColumnId, lane: string | null) => {
    const zone = `${lane ?? ''}:${columnId}`
    const accepts =
      dragging !== null &&
      (lane === null || lane === dragging.lane) &&
      acceptsDrop(moveFor(dragging.job, columnId))
    return {
      state: !dragging
        ? ('idle' as const)
        : accepts
          ? ('accept' as const)
          : ('refuse' as const),
      over: dropTarget === zone,
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!dragging || !event.dataTransfer.types.includes(BOARD_DRAG_TYPE)) {
          return
        }
        // Every column takes the drop, so a refused one can say why.
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        if (dropTarget !== zone) setDropTarget(zone)
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (
          event.relatedTarget instanceof Node &&
          event.currentTarget.contains(event.relatedTarget)
        ) {
          return
        }
        if (dropTarget === zone) setDropTarget(null)
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        event.preventDefault()
        const current = dragging
        setDragging(null)
        setDropTarget(null)
        if (!current) return
        if (event.dataTransfer.getData(BOARD_DRAG_TYPE) !== current.id) return
        applyMove(current.job, columnId, lane !== null && lane !== current.lane)
      },
    }
  }

  // — Header facts and filters —
  const totalOf = (id: BoardColumnId) =>
    columns.find((column) => column.id === id)?.total
  const openTotals = OPEN_BOARD_COLUMN_IDS.map(totalOf)
  const openTotal = openTotals.every((total) => total !== undefined)
    ? openTotals.reduce<number>((sum, total) => sum + (total ?? 0), 0)
    : undefined
  // The status's total, not the cards loaded: every failure under the filter.
  const failed = board.statusTotals.RENDER_FAILED ?? 0
  const facts: ListFact[] = []
  if (openTotal !== undefined) {
    facts.push({ id: 'open', label: t`${openTotal} em aberto` })
  }
  if (failed > 0) {
    facts.push({
      id: 'render-failed',
      tone: 'critical',
      label: t`${failed} com falha na emissão`,
    })
  }
  const groupLabels: Record<BoardGroup, string> = {
    status: t`Status`,
    technician: t`Técnico`,
  }

  const chips: FilterChip[] = []
  if (technician) {
    chips.push({
      id: 'technician',
      label: t`Atribuídas a mim`,
      text: t`Atribuídas a mim`,
      onRemove: () => void setTechnicianParam(null),
    })
  }
  if (due) {
    chips.push({
      id: 'due',
      label: i18n._(DUE_LABEL[due]),
      text: i18n._(DUE_LABEL[due]),
      onRemove: () => void setDueFilter(''),
    })
  }
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setDueFilter('')
    void setTechnicianParam(null)
  }

  const loading = board.isLoading || isContextSwitching
  const lanesMode = group === 'technician'
  const lanes =
    group === 'technician'
      ? technicianLanes(
          columns
            .filter((column) => column.id !== 'approved' || approvedOpen)
            .flatMap((column) => column.jobs),
        )
      : null
  const openLanes = technicianLanes(
    columns
      .filter((column) => OPEN_BOARD_COLUMN_IDS.includes(column.id))
      .flatMap((column) => column.jobs),
  )
  const partialCounts = columns.some(
    (column) => OPEN_BOARD_COLUMN_IDS.includes(column.id) && column.truncated,
  )
  const approvedColumn = columns.find((column) => column.id === 'approved')
  const approvedCount =
    approvedColumn && approvedColumn.total !== undefined
      ? countLabel(approvedColumn)
      : undefined
  // An empty column folds to a slim strip (still a drop target) so the rest
  // fit; not in swimlanes, where every lane keeps the same column grid.
  const slim = (column: BoardColumnData) =>
    !loading && !lanesMode && column.id !== 'approved' && column.total === 0

  const columnShell = (
    column: BoardColumnData,
    lane: string | null,
    body: ReactNode,
    showHeader: boolean,
  ) => {
    const zone = dropZone(column.id, lane)
    const headingId = `board-${lane ?? 'all'}-${column.id}`
    return (
      <section
        key={column.id}
        aria-labelledby={showHeader ? headingId : undefined}
        aria-label={showHeader ? undefined : columnLabel(column.id)}
        data-board-column={column.id}
        data-drop-state={zone.state}
        onDragOver={zone.onDragOver}
        onDragLeave={zone.onDragLeave}
        onDrop={zone.onDrop}
        className={cn(
          'flex min-w-[min(12rem,82vw)] flex-1 basis-0 max-sm:min-w-[82vw] snap-start flex-col gap-2 rounded-2xl bg-muted/56 p-2 outline-2 outline-transparent transition-[outline-color,opacity] dark:bg-muted/32',
          zone.state === 'accept' && 'outline-ring/56',
          zone.state === 'accept' && zone.over && 'outline-ring',
          zone.state === 'refuse' && 'opacity-72',
        )}
      >
        {showHeader ? (
          <header className="flex items-center gap-2 px-1.5 pt-0.5">
            <span
              aria-hidden
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                STATUS_TONE[COLUMN_TONE[column.id]].dot,
              )}
            />
            <h2 id={headingId} className="font-medium text-sm">
              {columnLabel(column.id)}
            </h2>
            <span className="text-muted-foreground text-sm tabular-nums">
              {countLabel(column)}
            </span>
            {column.id === 'approved' ? (
              <Button
                size="icon-xs"
                variant="ghost"
                className="ms-auto"
                aria-label={t`Recolher aprovadas`}
                aria-expanded
                onClick={() => setApprovedOpen(false)}
              >
                <ChevronLeftIcon />
              </Button>
            ) : null}
          </header>
        ) : null}
        {zone.state === 'accept' ? (
          <p className="rounded-xl border bg-background px-3 py-2 text-sm">
            <Trans>Soltar para enviar para revisão</Trans>
          </p>
        ) : null}
        {body}
      </section>
    )
  }

  const columnBody = (
    column: BoardColumnData,
    jobs: Job[],
    inLane: boolean,
  ) => {
    const shown = jobs.length
    const loaded = column.jobs.length
    const total = column.total
    if (loading) {
      return (
        <div className="flex flex-col gap-2" aria-hidden>
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      )
    }
    return (
      <>
        {jobs.length > 0 ? (
          <ol className="flex flex-col gap-2">{jobs.map(renderCard)}</ol>
        ) : inLane ? (
          <div className="min-h-10" />
        ) : (
          <p className="px-1.5 py-4 text-center text-muted-foreground text-sm">
            <Trans>Nenhuma calibração</Trans>
          </p>
        )}
        {!inLane &&
        column.truncated &&
        column.total !== undefined &&
        column.id === 'approved' ? (
          <p className="px-1.5 text-muted-foreground text-xs">
            <Trans>
              Contagem parcial: {shown} aprovadas em 7 dias entre as{' '}
              {BOARD_APPROVED_LIMIT} aprovadas criadas mais recentemente, de{' '}
              {total}.{' '}
              <Link
                to="/dashboard/jobs"
                search={{ status: boardStatusOf(column.id) }}
                className="text-link hover:underline"
              >
                Ver na lista
              </Link>
            </Trans>
          </p>
        ) : null}
        {!inLane &&
        column.truncated &&
        column.total !== undefined &&
        column.id !== 'approved' ? (
          <p className="px-1.5 text-muted-foreground text-xs">
            <Trans>
              Mostrando {loaded} de {total}.{' '}
              <Link
                to="/dashboard/jobs"
                search={{ status: boardStatusOf(column.id) }}
                className="text-link hover:underline"
              >
                Ver na lista
              </Link>
            </Trans>
          </p>
        ) : null}
      </>
    )
  }

  const collapsedApproved = (lane: string | null) => (
    <button
      key="approved"
      type="button"
      onClick={() => setApprovedOpen(true)}
      aria-expanded={false}
      aria-label={
        approvedCount === undefined
          ? t`Mostrar aprovadas nos últimos 7 dias`
          : approvedColumn?.truncated
            ? t`Mostrar aprovadas nos últimos 7 dias (${approvedCount}, contagem parcial)`
            : t`Mostrar aprovadas nos últimos 7 dias (${approvedCount})`
      }
      data-board-column="approved"
      data-lane={lane ?? undefined}
      className="flex w-11 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl bg-muted/56 px-1 py-3 text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring dark:bg-muted/32"
    >
      <ChevronRightIcon className="size-4" />
      <span className="tabular-nums">{approvedCount ?? ''}</span>
      <span className="[writing-mode:vertical-rl]">
        <Trans>Aprovadas · 7 dias</Trans>
      </span>
    </button>
  )

  /** An empty column, folded: its count, its name, and still a drop target. */
  const slimColumn = (column: BoardColumnData) => {
    const zone = dropZone(column.id, null)
    const label = columnLabel(column.id)
    return (
      <section
        key={column.id}
        aria-label={t`${label}: nenhuma calibração`}
        data-board-column={column.id}
        data-drop-state={zone.state}
        data-slim=""
        onDragOver={zone.onDragOver}
        onDragLeave={zone.onDragLeave}
        onDrop={zone.onDrop}
        className={cn(
          'flex w-11 shrink-0 snap-start flex-col items-center gap-2 rounded-2xl bg-muted/56 px-1 py-3 text-muted-foreground text-sm outline-2 outline-transparent transition-[outline-color,opacity] dark:bg-muted/32',
          zone.state === 'accept' && 'outline-ring/56',
          zone.state === 'accept' && zone.over && 'outline-ring',
          zone.state === 'refuse' && 'opacity-72',
        )}
      >
        <span
          aria-hidden
          className={cn(
            'size-1.5 shrink-0 rounded-full',
            STATUS_TONE[COLUMN_TONE[column.id]].dot,
          )}
        />
        <span aria-hidden className="tabular-nums">
          0
        </span>
        <span aria-hidden className="[writing-mode:vertical-rl]">
          {columnLabel(column.id)}
        </span>
      </section>
    )
  }

  const columnsRow = (
    lane: string | null,
    jobsOf: (column: BoardColumnData) => Job[],
    showHeader: boolean,
  ) => (
    <div className="flex items-start gap-3">
      {columns.map((column) =>
        column.id === 'approved' && !approvedOpen
          ? collapsedApproved(lane)
          : slim(column)
            ? slimColumn(column)
            : columnShell(
                column,
                lane,
                columnBody(column, jobsOf(column), !showHeader),
                showHeader,
              ),
      )}
    </div>
  )

  return (
    <PageContainer width="wide">
      <ListHeader
        title={t`Pipeline de calibrações`}
        media={<IconTile icon={CalibrationIcon} />}
        facts={facts}
        updatedAt={board.updatedAt}
        description={t`Cada coluna é um estado da calibração.`}
        primaryAction={
          <Button render={<Link to="/dashboard/jobs/new" />}>
            <PlusIcon />
            <Trans>Nova calibração</Trans>
          </Button>
        }
      />
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar número ou certificado…`}
            aria-label={t`Buscar por número ou certificado`}
            className="sm:w-60"
          />
          <JobsViewSwitch value="board" onValueChange={onViewChange} />
          <ListToolbarEnd>
            <label className="flex items-center gap-2 text-muted-foreground text-sm">
              <span className="max-sm:sr-only">
                <Trans>Agrupar por</Trans>
              </span>
              <Select
                value={group ?? 'status'}
                onValueChange={(value) =>
                  void setGroup(value === 'technician' ? 'technician' : null)
                }
                items={groupLabels}
              >
                <SelectTrigger
                  size="sm"
                  className="w-32"
                  aria-label={t`Agrupar por`}
                >
                  <SelectValue>{groupLabels[group ?? 'status']}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="status">{groupLabels.status}</SelectItem>
                  <SelectItem value="technician">
                    {groupLabels.technician}
                  </SelectItem>
                </SelectPopup>
              </Select>
            </label>
            {!desktop ? (
              <ListFilterMenu activeCount={due ? 1 : 0}>
                <MenuGroup>
                  <MenuGroupLabel>
                    <Trans>Prazo</Trans>
                  </MenuGroupLabel>
                  <MenuRadioGroup
                    value={due}
                    onValueChange={(value) => {
                      const next = JOBS_LIST_DUE_FILTERS.find(
                        (option) => option === value,
                      )
                      void setDueFilter(next ?? '')
                    }}
                  >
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
              </ListFilterMenu>
            ) : null}
          </ListToolbarEnd>
        </ListToolbar>
        <FilterChips chips={chips} onClearAll={clearFilters} />

        {!loading && openLanes.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="text-muted-foreground">
              {partialCounts
                ? t`Em aberto por técnico (parcial)`
                : t`Em aberto por técnico`}
            </span>
            <ul
              aria-label={t`Calibrações em aberto por técnico`}
              className="contents"
            >
              {openLanes.map((lane) => (
                <li
                  key={lane.id ?? 'none'}
                  className="flex items-center gap-1.5"
                >
                  <span
                    className={cn(lane.id === null && STATUS_TONE.warning.text)}
                  >
                    {lane.name}
                  </span>
                  <span className="font-medium font-mono tabular-nums">
                    {lane.open}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </ListFrame>

      {board.error && !isContextSwitching ? (
        <ListErrorState
          title={t`Não foi possível carregar o quadro`}
          error={board.error}
          onRetry={board.refetch}
        />
      ) : (
        <div
          role="region"
          aria-label={t`Quadro de calibrações`}
          // Native drag-and-drop does not scroll a horizontal container: near
          // either edge a drag scrolls the board, so every column is reachable.
          onDragOver={(event) => {
            if (!dragging) return
            const step = edgeScrollStep(
              event.clientX,
              event.currentTarget.getBoundingClientRect(),
            )
            if (step !== 0) event.currentTarget.scrollLeft += step
          }}
          className="-mx-(--page-gutter,1rem) snap-x snap-mandatory overflow-x-auto scroll-px-(--page-gutter,1rem) px-(--page-gutter,1rem) pb-3 sm:snap-none"
        >
          {lanes ? (
            <div className="flex flex-col gap-6">
              {columnsHeaderRow(columns, approvedOpen, countLabel)}
              {lanes.length === 0 && !loading ? (
                <p className="text-muted-foreground text-sm">
                  <Trans>Nenhuma calibração com estes filtros.</Trans>
                </p>
              ) : null}
              {lanes.map((lane) => (
                <section
                  key={lane.id ?? 'none'}
                  aria-label={laneLabel(lane.name, lane.open)}
                  className="flex flex-col gap-2"
                >
                  <h2 className="sticky start-0 flex w-fit items-center gap-2 font-medium text-sm">
                    {lane.name}
                    <span className="font-normal text-muted-foreground tabular-nums">
                      {plural(
                        { open: lane.open },
                        {
                          0: '0 em aberto',
                          one: '# em aberto',
                          other: '# em aberto',
                        },
                      )}
                    </span>
                  </h2>
                  {columnsRow(
                    lane.id ?? '',
                    (column) =>
                      column.jobs.filter(
                        (job) => (job.technicianId ?? '') === (lane.id ?? ''),
                      ),
                    false,
                  )}
                </section>
              ))}
            </div>
          ) : (
            columnsRow(null, (column) => column.jobs, true)
          )}
        </div>
      )}

      <p aria-live="polite" aria-atomic className="sr-only">
        {announcement}
      </p>

      <JobPeek
        peek={peek.peekProps}
        id={peek.shownId}
        row={allJobs.find((job) => jobRouteId(job) === peek.shownId)}
      />

      {submitCheck ? (
        <Suspense fallback={null}>
          <BoardSubmitCheck
            key={submitCheck.id}
            jobId={submitCheck.id}
            jobCode={submitCheck.code}
            open={submitCheckOpen}
            onOpenChange={(open) => {
              setSubmitCheckOpen(open)
              if (!open) {
                const code = submitCheck.code
                setAnnouncement(t`${code} continua onde estava.`)
              }
            }}
            onSubmitted={(code) => {
              setSubmitCheckOpen(false)
              toast.success(t`Calibração enviada para revisão`, {
                description: t`${code} · aguarda um aprovador em Decisões.`,
              })
              setAnnouncement(t`${code} enviada para revisão.`)
            }}
            onOpenBench={(id) =>
              void navigate({
                to: '/dashboard/jobs/$id/execute',
                params: { id },
              })
            }
          />
        </Suspense>
      ) : null}
    </PageContainer>
  )
}

/** A column's count: the status totals; for Aprovadas, the window ("N+" when partial). */
function countLabel(column: BoardColumnData): string {
  if (column.id === 'approved') {
    return approvedCountLabel(column.jobs.length, column.truncated)
  }
  return column.total === undefined ? '' : String(column.total)
}

/** A swimlane's name: the technician and the open work. */
function laneLabel(name: string, open: number) {
  return plural(open, {
    0: `${name}: 0 calibrações em aberto`,
    one: `${name}: # calibração em aberto`,
    other: `${name}: # calibrações em aberto`,
  })
}

function columnLabel(id: BoardColumnId) {
  return BOARD_COLUMNS.find((column) => column.id === id)?.label ?? id
}

/** The list's status filter of a column ("Ver na lista"); Emitindo opens failures. */
function boardStatusOf(id: BoardColumnId) {
  return BOARD_COLUMNS.find((column) => column.id === id)?.statuses[0]
}

/** The column titles once above the swimlanes (each lane repeats only cards). */
function columnsHeaderRow(
  columns: readonly BoardColumnData[],
  approvedOpen: boolean,
  countOf: (column: BoardColumnData) => string,
) {
  return (
    <div aria-hidden className="flex items-center gap-3">
      {columns.map((column) =>
        column.id === 'approved' && !approvedOpen ? (
          <span key={column.id} className="w-11 shrink-0" />
        ) : (
          <div
            key={column.id}
            className="flex min-w-[min(12rem,82vw)] flex-1 basis-0 max-sm:min-w-[82vw] items-center gap-2 px-3.5"
          >
            <span
              className={cn(
                'size-1.5 shrink-0 rounded-full',
                STATUS_TONE[COLUMN_TONE[column.id]].dot,
              )}
            />
            <span className="font-medium text-sm">
              {columnLabel(column.id)}
            </span>
            <span className="text-muted-foreground text-sm tabular-nums">
              {countOf(column)}
            </span>
          </div>
        ),
      )}
    </div>
  )
}
