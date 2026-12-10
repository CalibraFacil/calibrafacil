import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { useState, type ReactElement, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  PlusSignIcon,
  RefreshIcon,
  UserMultipleIcon,
} from '@hugeicons/core-free-icons'
import {
  CalibrationIcon,
  CalibrationRequestIcon,
  ControlChartIcon,
  CorrectiveActionIcon,
  NonconformityIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts'
import { useIsLabManager } from '@/hooks/use-current-role'

import { Button } from '@calibra-facil/ui/button'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@calibra-facil/ui/chart'
import { EmptyState } from '@calibra-facil/ui/empty'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Panel, type SignalTone } from '@calibra-facil/ui/instrument-panel'
import { ActivationChecklist } from '@/features/onboarding/activation-checklist'
import { PasskeyNudgeBanner } from '@/features/passkeys/components/passkey-nudge-banner'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import { cn } from '@calibra-facil/ui/utils'
import { jobRouteId } from '@/lib/route-identifiers'
import {
  useDashboardIndexData,
  type DashboardJob,
  type DashboardStats,
} from '@/features/dashboard/queries'
import {
  buildHealthSignals,
  buildPipeline,
  buildTrendSeries,
  defaultQueueView,
  dueTodayCount,
  formatDueDate,
  formatShortDate,
  formatStandardDue,
  jobTitle,
  QUEUE_VIEWS,
  qualityDecisionsPending,
  reviewCount,
  selectQueueJobs,
  sumTrend,
  type HealthSignal,
  type HealthSignalKey,
  type PipelineStage,
  type QueueView,
  type TrendWindow,
} from '@/features/dashboard/dashboard-model'
import {
  formatCalendarDate,
  formatInstant,
  formatPercentPoints,
} from '@calibra-facil/shared/format'

const DASHBOARD_INDEX_MOUNT_MARK = 'dashboard:index:mount'
const DASHBOARD_INDEX_DATA_READY_MARK = 'dashboard:index:data:ready'
const DASHBOARD_INDEX_FIRST_CONTENT_MARK = 'dashboard:index:first-content'

const FOCUS_RING_CLASS =
  'outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/** A list row inside a panel: full-bleed hover, inset focus ring. */
const PANEL_ROW_CLASS = cn(
  'flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-accent/50 sm:px-5',
  FOCUS_RING_CLASS,
)

const STAGE_TONE: Record<PipelineStage['status'], SignalTone> = {
  DRAFT: 'neutral',
  IN_PROGRESS: 'info',
  REVIEW: 'info',
  GENERATING_PDF: 'ok',
  RENDER_FAILED: 'critical',
}

// Review is the brand colour so the two "info" stages stay apart in the bar.
const STAGE_BAR_CLASS: Record<PipelineStage['status'], string> = {
  DRAFT: 'bg-muted-foreground/40',
  IN_PROGRESS: 'bg-info/60',
  REVIEW: 'bg-primary',
  GENERATING_PDF: 'bg-success',
  RENDER_FAILED: 'bg-destructive',
}

const HEALTH_ICON: Record<HealthSignalKey, IconSvgElement> = {
  nc: NonconformityIcon,
  capa: CorrectiveActionIcon,
  standards: ReferenceStandardIcon,
  competences: UserMultipleIcon,
  validity: ControlChartIcon,
}

const TREND_WINDOWS: ReadonlyArray<{ value: '30' | '90'; label: string }> = [
  { value: '30', label: '30 dias' },
  { value: '90', label: '90 dias' },
]

const trendChartConfig: ChartConfig = {
  approved: { label: 'Aprovadas', color: 'var(--primary)' },
  rejected: { label: 'Rejeitadas', color: 'var(--destructive)' },
}

const WORK_QUEUE_ID = 'fila-de-trabalho'

const queueSkeletonKeys = ['q-1', 'q-2', 'q-3', 'q-4', 'q-5']
const signalSkeletonKeys = ['h-1', 'h-2', 'h-3', 'h-4', 'h-5']
const standardSkeletonKeys = ['s-1', 's-2', 's-3']

function plural(count: number, singular: string, pluralForm: string) {
  return `${count} ${count === 1 ? singular : pluralForm}`
}

function mark(name: string) {
  if (typeof window === 'undefined' || !window.performance) return
  window.performance.mark(name)
}

function measure(name: string, startMark: string, endMark: string) {
  if (typeof window === 'undefined' || !window.performance) return

  try {
    window.performance.measure(name, startMark, endMark)
  } catch {
    // Marks may not exist if navigation was interrupted.
  }
}

/**
 * The laboratory's home. Reads top-down as the questions a lab manager asks
 * on arrival: what is late or due now (the strip), what do I work on next
 * (the queue) and is the quality system healthy (signals), then how the
 * month is going (pipeline, throughput).
 */
export function DashboardIndex() {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [updatedAt, setUpdatedAt] = useState<string | null>(null)
  const [refreshMessage, setRefreshMessage] = useState('')

  const isManager = useIsLabManager()
  const { data, isPending, isFetching, refetch, isRefetching } =
    useDashboardIndexData({
      activeOrganizationId,
      enabled: !isContextSwitching,
    })

  const isLoading = !data && (isPending || isFetching)
  const pipeline = buildPipeline(data?.statusBreakdown)
  // Null until the user picks a view: the default follows the data (a manager
  // with work in review opens on review) once it arrives.
  const [pickedQueueView, setPickedQueueView] = useState<QueueView | null>(null)
  const queueView = pickedQueueView ?? defaultQueueView(data, isManager)

  /** The deadline tiles open the queue's "Prazo" view and bring it into view. */
  function showDueQueue() {
    setPickedQueueView('due')
    const panel = document.getElementById(WORK_QUEUE_ID)
    if (!panel) return
    const reduceMotion = window.matchMedia?.(
      '(prefers-reduced-motion: reduce)',
    ).matches
    panel.scrollIntoView({
      behavior: reduceMotion ? 'auto' : 'smooth',
      block: 'start',
    })
    panel.focus({ preventScroll: true })
  }

  async function refreshDashboard() {
    const result = await refetch()
    if (result.error) return

    const time = formatInstant(new Date(), 'time')
    setUpdatedAt(time)
    setRefreshMessage(`Dados atualizados às ${time}`)
  }

  return (
    <PageContainer width="wide">
      <DashboardIndexMountMarker />
      {!isLoading ? (
        <>
          <DashboardIndexDataReadyMarker />
          <DashboardIndexFirstContentMarker />
        </>
      ) : null}

      <PageHeader
        title="Painel"
        meta={
          isLoading || !data
            ? undefined
            : buildHeaderMeta(data, pipeline.open, updatedAt)
        }
        actions={[
          {
            label: isRefetching ? 'Atualizando…' : 'Atualizar',
            icon: RefreshIcon,
            disabled: isRefetching,
            onClick: () => void refreshDashboard(),
          },
        ]}
        primaryAction={
          <Button
            render={<Link to="/dashboard/jobs/new" />}
            data-tour="new-calibration"
          >
            <HugeiconsIcon icon={PlusSignIcon} />
            Nova calibração
          </Button>
        }
      />
      {isLoading ? <Skeleton className="-mt-4 h-5 w-80" /> : null}
      <p className="sr-only" role="status" aria-live="polite">
        {refreshMessage}
      </p>

      <AttentionStrip
        data={data}
        isLoading={isLoading}
        onShowDueQueue={showDueQueue}
      />

      {/*
        Two independent columns so each side packs its own panels; a shared
        row grid would stretch the shorter panel to the taller neighbour.
        Below xl the columns dissolve (`contents`) and `order-*` interleaves
        the panels by importance.
      */}
      <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1.7fr)_minmax(20rem,1fr)] xl:items-start">
        {/* Under the attention strip, never in front of it, so nothing that
            loads later shifts the numbers the page opens on. On a phone it
            follows the work queue, so the queue is not pushed down by setup
            nudges; from xl it spans the top of the grid. The passkey nudge
            appears only after its own check; the checklist shows what a
            laboratory still setting up has left, and removes itself once the
            first certificate is issued. Keyed by organization: the dismissal
            is read once through a state initialiser. `empty:hidden` drops the
            wrapper (and its flex gap) when neither renders. */}
        <div className="contents xl:flex xl:flex-col xl:gap-4">
          <div className="order-1 xl:order-none">
            <WorkQueuePanel
              data={data}
              view={queueView}
              onViewChange={setPickedQueueView}
              isLoading={isLoading}
            />
          </div>
          <div className="order-5 xl:order-none">
            <ThroughputPanel data={data} isLoading={isLoading} />
          </div>
        </div>
        {/* After the queue in the DOM (screen readers and keyboard reach the
            work first on a phone); `xl:order-first` lifts it above the grid. */}
        <div className="order-2 flex flex-col gap-4 empty:hidden xl:order-first xl:col-span-full">
          <PasskeyNudgeBanner />
          {activeOrganizationId ? (
            <ActivationChecklist
              key={activeOrganizationId}
              organizationId={activeOrganizationId}
            />
          ) : null}
        </div>
        <div className="contents xl:flex xl:flex-col xl:gap-4">
          <div className="order-3 xl:order-none">
            <QualitySignalsPanel data={data} isLoading={isLoading} />
          </div>
          <div className="order-4 xl:order-none">
            <PipelinePanel
              stages={pipeline.stages}
              open={pipeline.open}
              data={data}
              isLoading={isLoading}
            />
          </div>
        </div>
        {/* Full width under both columns from xl: the two columns end close
            together and no column is left with a dead zone beneath it. */}
        <div className="order-6 xl:order-last xl:col-span-full">
          <TraceabilityPanel
            standards={data?.standardsWatchlist ?? []}
            isLoading={isLoading}
          />
        </div>
      </div>
    </PageContainer>
  )
}

function buildHeaderMeta(
  data: DashboardStats,
  open: number,
  updatedAt: string | null,
): PageMetaItem[] {
  const attention = qualityDecisionsPending(data).total

  const items: PageMetaItem[] = [
    data.overdueJobs > 0
      ? {
          id: 'deadline',
          tone: 'critical',
          label: plural(
            data.overdueJobs,
            'calibração atrasada',
            'calibrações atrasadas',
          ),
        }
      : { id: 'deadline', tone: 'ok', label: 'Prazos em dia' },
    {
      id: 'open',
      label: plural(open, 'calibração em aberto', 'calibrações em aberto'),
    },
  ]
  if (attention > 0) {
    items.push({
      id: 'quality',
      // Critical, like the Qualidade badge and the quality panel rows.
      tone: 'critical',
      label: plural(
        attention,
        'decisão de qualidade pendente',
        'decisões de qualidade pendentes',
      ),
    })
  }
  if (updatedAt) {
    items.push({ id: 'updated', label: `Atualizado às ${updatedAt}` })
  }
  return items
}

// — Attention strip: what is late or due now —

function AttentionStrip({
  data,
  isLoading,
  onShowDueQueue,
}: {
  data: DashboardStats | undefined
  isLoading: boolean
  /** Opens the work queue on its deadline view (there is no filtered list). */
  onShowDueQueue: () => void
}) {
  if (isLoading || !data) {
    return (
      <StatStrip columns={4} aria-busy="true">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="flex flex-col gap-2.5 bg-card p-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-10" />
            <Skeleton className="h-3 w-28" />
          </div>
        ))}
      </StatStrip>
    )
  }

  const overdue = data.overdueJobs
  // The API's dueToday includes the overdue ones; the tile counts only today.
  const dueToday = dueTodayCount(data)
  const inReview = reviewCount(data)
  const expiring = data.expiringStandards
  const dueLater = Math.max(0, data.dueNextSevenDays - dueToday)

  return (
    <StatStrip columns={4} aria-label="O que precisa de atenção">
      <SignalTile
        label="Atrasadas"
        value={overdue}
        tone={overdue > 0 ? 'critical' : 'neutral'}
        hint={overdue > 0 ? 'passaram do prazo' : 'nenhuma em atraso'}
        render={
          <button
            type="button"
            className="text-start"
            aria-controls={WORK_QUEUE_ID}
            onClick={onShowDueQueue}
          />
        }
      />
      <SignalTile
        label="Vencem hoje"
        value={dueToday}
        tone={dueToday > 0 ? 'warning' : 'neutral'}
        hint={
          dueLater > 0
            ? `+ ${dueLater} nos próximos 7 dias`
            : 'nada mais nos próximos 7 dias'
        }
        render={
          <button
            type="button"
            className="text-start"
            aria-controls={WORK_QUEUE_ID}
            onClick={onShowDueQueue}
          />
        }
      />
      <SignalTile
        label="Em revisão"
        value={inReview}
        tone={inReview > 0 ? 'info' : 'neutral'}
        hint={
          inReview > 0 ? 'aguardam aprovação técnica' : 'fila de revisão vazia'
        }
        render={<Link to="/dashboard/jobs" search={{ status: 'REVIEW' }} />}
      />
      <SignalTile
        label="Padrões a vencer"
        value={expiring}
        tone={expiring > 0 ? 'warning' : 'neutral'}
        hint={
          expiring > 0
            ? 'calibração vence em 30 dias'
            : 'rastreabilidade em dia'
        }
        render={<Link to="/dashboard/standards" />}
      />
    </StatStrip>
  )
}

// — Panels —

function PanelTitleRow({
  title,
  meta,
  action,
}: {
  title: string
  meta?: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 gap-y-2">
      <div className="flex min-w-0 flex-col gap-x-2 gap-y-0.5 sm:flex-row sm:items-baseline">
        <h2 className="text-sm font-semibold">{title}</h2>
        {meta ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {meta}
          </span>
        ) : null}
      </div>
      {action}
    </div>
  )
}

function PanelFooterLink({
  children,
  render,
}: {
  children: ReactNode
  /** The router link, e.g. `<Link to="/dashboard/jobs" />`. */
  render: ReactElement
}) {
  return (
    <div className="flex justify-end border-t px-2 py-1.5">
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-foreground"
        render={render}
      >
        {children}
        <HugeiconsIcon icon={ArrowRight01Icon} />
      </Button>
    </div>
  )
}

function WorkQueuePanel({
  data,
  view,
  onViewChange,
  isLoading,
}: {
  data: DashboardStats | undefined
  view: QueueView
  onViewChange: (view: QueueView) => void
  isLoading: boolean
}) {
  const jobs = selectQueueJobs(data, view)

  return (
    <Panel
      id={WORK_QUEUE_ID}
      // Focus target of the deadline tiles; scroll-mt clears the page edge.
      tabIndex={-1}
      aria-label="Fila de trabalho"
      className="scroll-mt-4 overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="px-4 pt-4 pb-3 sm:px-5">
        <PanelTitleRow
          title="Fila de trabalho"
          meta={
            data
              ? `${plural(data.dueNextSevenDays, 'prazo', 'prazos')} em 7 dias`
              : undefined
          }
          action={
            <SegmentedControl
              name="dashboard-queue-view"
              size="sm"
              value={view}
              onValueChange={onViewChange}
              options={QUEUE_VIEWS}
            />
          }
        />
      </div>

      <div className="border-t">
        {isLoading ? (
          <div className="divide-y">
            {queueSkeletonKeys.map((key) => (
              <div key={key} className="flex items-center gap-3 px-5 py-3">
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-5 w-20" />
              </div>
            ))}
          </div>
        ) : jobs.length > 0 ? (
          <ol className="divide-y">
            {jobs.map((job) => (
              <li key={job.id}>
                <QueueRow job={job} view={view} />
              </li>
            ))}
          </ol>
        ) : (
          <EmptyState
            size="sm"
            icon={view === 'recent' ? CalibrationIcon : CheckmarkCircle02Icon}
            title={
              view === 'due'
                ? 'Nenhum prazo próximo'
                : view === 'review'
                  ? 'Nada aguardando revisão'
                  : 'Nenhuma calibração registrada'
            }
            description={
              view === 'due'
                ? 'Não há calibrações vencidas nem com prazo nos próximos sete dias.'
                : view === 'review'
                  ? 'Todas as execuções submetidas já foram avaliadas.'
                  : 'Crie a primeira calibração para vê-la aqui.'
            }
          />
        )}
      </div>

      {/* Intake is work to triage, not a quality signal: it sits with the
          queue and shows only while something waits. */}
      {data && data.pendingCalibrationRequests > 0 ? (
        <Link
          to="/dashboard/requests"
          search={{ status: 'PENDING' }}
          className={cn(PANEL_ROW_CLASS, 'border-t text-sm')}
        >
          <HugeiconsIcon
            icon={CalibrationRequestIcon}
            aria-hidden
            className={cn('size-4 shrink-0', STATUS_TONE.info.icon)}
          />
          <span className="min-w-0 flex-1 truncate">
            <span className="font-mono font-semibold tabular-nums">
              {data.pendingCalibrationRequests}
            </span>{' '}
            {data.pendingCalibrationRequests === 1
              ? 'solicitação aguarda triagem'
              : 'solicitações aguardam triagem'}
          </span>
          <HugeiconsIcon
            icon={ArrowRight01Icon}
            aria-hidden
            className="size-4 shrink-0 text-muted-foreground/80"
          />
        </Link>
      ) : null}

      <PanelFooterLink
        render={
          <Link
            to="/dashboard/jobs"
            search={view === 'review' ? { status: 'REVIEW' } : {}}
          />
        }
      >
        {view === 'review'
          ? 'Abrir a fila de revisão'
          : 'Abrir todas as calibrações'}
      </PanelFooterLink>
    </Panel>
  )
}

function QueueRow({ job, view }: { job: DashboardJob; view: QueueView }) {
  const routeId = jobRouteId(job)
  const isOverdue = Boolean(job.isOverdue) && view !== 'recent'
  const trailing =
    view === 'recent'
      ? formatShortDate(job.createdAt)
      : formatDueDate(job.dueDate, job.isOverdue)
  const trailingTone: SignalTone = isOverdue
    ? 'critical'
    : view === 'due' && trailing === 'Hoje'
      ? 'warning'
      : 'neutral'
  const statusTone = JOB_STATUS.tone(job.status)

  const content = (
    <>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-medium">{jobTitle(job)}</span>
          <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground max-sm:hidden">
            {job.jobId}
          </span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {job.customerName ?? 'Cliente não informado'}
          {job.technicianName ? ` · ${job.technicianName}` : ''}
        </span>
      </span>
      <StatusBadge tone={statusTone} className="max-sm:hidden">
        {JOB_STATUS.label(job.status)}
      </StatusBadge>
      <span
        className={cn(
          'w-24 shrink-0 text-end text-xs tabular-nums sm:w-28',
          trailingTone === 'neutral'
            ? 'text-muted-foreground'
            : cn('font-medium', STATUS_TONE[trailingTone].text),
        )}
      >
        {trailing}
      </span>
    </>
  )

  if (job.status === 'IN_PROGRESS' && view === 'due') {
    return (
      <Link
        to="/dashboard/jobs/$id/execute"
        params={{ id: routeId }}
        preload="intent"
        className={PANEL_ROW_CLASS}
      >
        {content}
      </Link>
    )
  }

  return (
    <Link
      to="/dashboard/jobs/$id"
      params={{ id: routeId }}
      preload="intent"
      className={PANEL_ROW_CLASS}
    >
      {content}
    </Link>
  )
}

function QualitySignalsPanel({
  data,
  isLoading,
}: {
  data: DashboardStats | undefined
  isLoading: boolean
}) {
  // Standards are in the attention strip; the rest of the quality system here.
  const signals = data
    ? buildHealthSignals(data).filter((signal) => signal.key !== 'standards')
    : []
  // Same number as the page meta and the sidebar's Qualidade badge; rows that
  // are only being followed (warning) are counted apart.
  const decisions = data ? qualityDecisionsPending(data).total : 0
  const followed = signals.filter((signal) => signal.tone === 'warning').length

  return (
    <Panel className="overflow-hidden">
      <div className="px-4 pt-4 pb-3 sm:px-5">
        <PanelTitleRow
          title="Sistema da qualidade"
          meta={
            data
              ? decisions > 0
                ? plural(decisions, 'decisão pendente', 'decisões pendentes')
                : followed > 0
                  ? plural(
                      followed,
                      'ponto em acompanhamento',
                      'pontos em acompanhamento',
                    )
                  : 'tudo em ordem'
              : undefined
          }
        />
      </div>
      <ul className="divide-y border-t">
        {isLoading
          ? signalSkeletonKeys.map((key) => (
              <li key={key} className="flex items-center gap-3 px-5 py-3">
                <Skeleton className="size-4 rounded" />
                <Skeleton className="h-4 flex-1" />
                <Skeleton className="h-4 w-6" />
              </li>
            ))
          : signals.map((signal) => (
              <li key={signal.key}>
                <SignalRow signal={signal} />
              </li>
            ))}
      </ul>
    </Panel>
  )
}

function SignalRow({ signal }: { signal: HealthSignal }) {
  const content = (
    <>
      <HugeiconsIcon
        icon={HEALTH_ICON[signal.key]}
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm">{signal.label}</span>
        <span
          className={cn(
            'block truncate text-xs',
            signal.tone === 'critical' || signal.tone === 'warning'
              ? STATUS_TONE[signal.tone].text
              : 'text-muted-foreground',
          )}
        >
          {signal.hint}
        </span>
      </span>
      <span
        className={cn(
          'font-mono text-base font-semibold tabular-nums',
          signal.value === 0 ? 'text-muted-foreground' : 'text-foreground',
        )}
      >
        {signal.value}
      </span>
      <HugeiconsIcon
        icon={ArrowRight01Icon}
        aria-hidden
        className="size-4 shrink-0 text-muted-foreground/80"
      />
    </>
  )

  switch (signal.key) {
    case 'nc':
      return (
        <Link
          to="/dashboard/nc"
          search={{ status: 'open' }}
          className={PANEL_ROW_CLASS}
        >
          {content}
        </Link>
      )
    case 'capa':
      return (
        <Link
          to="/dashboard/capa"
          search={{ status: 'OPEN' }}
          className={PANEL_ROW_CLASS}
        >
          {content}
        </Link>
      )
    case 'standards':
      return (
        <Link to="/dashboard/standards" className={PANEL_ROW_CLASS}>
          {content}
        </Link>
      )
    case 'competences':
      return (
        <Link to="/dashboard/personnel" className={PANEL_ROW_CLASS}>
          {content}
        </Link>
      )
    case 'validity':
      return (
        <Link to="/dashboard/spc" className={PANEL_ROW_CLASS}>
          {content}
        </Link>
      )
  }
}

function PipelinePanel({
  stages,
  open,
  data,
  isLoading,
}: {
  stages: PipelineStage[]
  open: number
  data: DashboardStats | undefined
  isLoading: boolean
}) {
  const approved = data?.approvedThisMonth ?? 0
  const rejected = data?.rejectedThisMonth ?? 0
  const decided = approved + rejected

  return (
    <Panel className="p-4 sm:p-5">
      <PanelTitleRow
        title="Em andamento"
        meta={isLoading ? undefined : plural(open, 'calibração', 'calibrações')}
      />

      <div
        className="mt-3 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
        aria-hidden="true"
      >
        {!isLoading && open > 0
          ? stages
              .filter((stage) => stage.count > 0)
              .map((stage) => (
                <span
                  key={stage.status}
                  className={cn('h-full', STAGE_BAR_CLASS[stage.status])}
                  style={{ flexBasis: `${stage.share * 100}%` }}
                />
              ))
          : null}
      </div>

      <ul className="mt-3 -mx-2 grid gap-0.5">
        {stages.map((stage) => (
          <li key={stage.status}>
            <Link
              to="/dashboard/jobs"
              search={{ status: stage.status }}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-accent/50',
                FOCUS_RING_CLASS,
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  STAGE_BAR_CLASS[stage.status],
                )}
              />
              <span
                className={cn(
                  'min-w-0 flex-1 truncate',
                  stage.status === 'RENDER_FAILED' &&
                    stage.count > 0 &&
                    STATUS_TONE[STAGE_TONE[stage.status]].text,
                )}
              >
                {stage.label}
              </span>
              {isLoading ? (
                <Skeleton className="h-4 w-6" />
              ) : (
                <span
                  className={cn(
                    'font-mono text-sm font-medium tabular-nums',
                    stage.count === 0 && 'text-muted-foreground',
                  )}
                >
                  {stage.count}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>

      <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">
        Decisões de revisão no mês
      </p>
      <dl className="mt-2 grid grid-cols-3 gap-3">
        <MonthFigure label="Aprovadas" value={approved} isLoading={isLoading} />
        <MonthFigure
          label="Rejeitadas"
          value={rejected}
          tone={rejected > 0 ? 'critical' : undefined}
          isLoading={isLoading}
        />
        <MonthFigure
          label="Aprovação"
          value={
            decided > 0
              ? formatPercentPoints(data?.approvalRate ?? 0, { maxDecimals: 1 })
              : '—'
          }
          isLoading={isLoading}
        />
      </dl>
    </Panel>
  )
}

function MonthFigure({
  label,
  value,
  tone,
  isLoading,
}: {
  label: string
  value: ReactNode
  tone?: SignalTone
  isLoading: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1">
        {isLoading ? (
          <Skeleton className="h-5 w-10" />
        ) : (
          <span
            className={cn(
              'font-mono text-lg font-semibold tabular-nums',
              tone && STATUS_TONE[tone].text,
            )}
          >
            {value}
          </span>
        )}
      </dd>
    </div>
  )
}

function ThroughputPanel({
  data,
  isLoading,
}: {
  data: DashboardStats | undefined
  isLoading: boolean
}) {
  const [range, setRange] = useState<'30' | '90'>('30')
  const days: TrendWindow = range === '90' ? 90 : 30
  const series = buildTrendSeries(data?.calibrationTrend, days)
  const totals = sumTrend(series)

  return (
    <Panel className="p-4 sm:p-5">
      <PanelTitleRow
        title="Decisões de revisão"
        meta={
          isLoading ? undefined : (
            <span className="inline-flex items-center gap-3">
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden className="size-2 rounded-full bg-primary" />
                {plural(totals.approved, 'aprovada', 'aprovadas')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-2 rounded-full bg-destructive"
                />
                {plural(totals.rejected, 'rejeitada', 'rejeitadas')}
              </span>
            </span>
          )
        }
        action={
          <SegmentedControl
            name="dashboard-trend-window"
            size="sm"
            value={range}
            onValueChange={setRange}
            options={TREND_WINDOWS}
          />
        }
      />

      {isLoading ? (
        <Skeleton className="mt-4 h-44 rounded-xl" />
      ) : totals.approved + totals.rejected === 0 ? (
        <EmptyState
          size="sm"
          className="mt-4 rounded-xl bg-muted/40"
          title="Nenhuma decisão no período"
          description="O ritmo aparece aqui conforme calibrações forem aprovadas ou rejeitadas na revisão técnica."
        />
      ) : (
        <ChartContainer
          config={trendChartConfig}
          className="mt-4 aspect-auto h-44 w-full"
        >
          <AreaChart
            data={series}
            margin={{ top: 4, right: 4, left: 4, bottom: 0 }}
          >
            <defs>
              <linearGradient
                id="dashboard-approved"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="var(--color-approved)"
                  stopOpacity={0.24}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-approved)"
                  stopOpacity={0.02}
                />
              </linearGradient>
              <linearGradient
                id="dashboard-rejected"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="var(--color-rejected)"
                  stopOpacity={0.2}
                />
                <stop
                  offset="100%"
                  stopColor="var(--color-rejected)"
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={(value: string) =>
                formatCalendarDate(value, 'day-month')
              }
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  indicator="line"
                  labelFormatter={(value) =>
                    formatCalendarDate(String(value), 'weekday-day-month')
                  }
                />
              }
            />
            <Area
              dataKey="rejected"
              type="monotone"
              stroke="var(--color-rejected)"
              strokeWidth={1.5}
              fill="url(#dashboard-rejected)"
              isAnimationActive={false}
            />
            <Area
              dataKey="approved"
              type="monotone"
              stroke="var(--color-approved)"
              strokeWidth={1.5}
              fill="url(#dashboard-approved)"
              isAnimationActive={false}
            />
          </AreaChart>
        </ChartContainer>
      )}
    </Panel>
  )
}

function TraceabilityPanel({
  standards,
  isLoading,
}: {
  standards: DashboardStats['standardsWatchlist']
  isLoading: boolean
}) {
  return (
    <Panel className="overflow-hidden">
      <div className="px-4 pt-4 pb-3 sm:px-5">
        <PanelTitleRow
          title="Padrões a vencer"
          meta={isLoading ? undefined : 'próximos 30 dias'}
        />
      </div>

      <div className="border-t">
        {isLoading ? (
          <div className="divide-y">
            {standardSkeletonKeys.map((key) => (
              <div key={key} className="px-5 py-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="mt-1.5 h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : standards.length > 0 ? (
          <ol className="divide-y">
            {standards.map((standard) => {
              const due = formatStandardDue(standard.nextCalibrationDate)
              return (
                <li key={standard.id}>
                  <Link
                    to="/dashboard/standards/$id"
                    params={{ id: standardRouteId(standard) }}
                    preload="intent"
                    className={PANEL_ROW_CLASS}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {standard.name}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-xs tabular-nums text-muted-foreground">
                        {standard.serialNumber} · cert.{' '}
                        {standard.certificateNumber}
                      </span>
                    </span>
                    <span className="shrink-0 text-end">
                      <span
                        className={cn(
                          'block text-xs font-medium tabular-nums',
                          STATUS_TONE.warning.text,
                        )}
                      >
                        {due}
                      </span>
                      <span className="block text-xs tabular-nums text-muted-foreground">
                        {formatShortDate(standard.nextCalibrationDate)}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        ) : (
          <div className="flex items-center gap-3 px-5 py-4">
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              className={cn('size-4 shrink-0', STATUS_TONE.ok.icon)}
              aria-hidden="true"
            />
            <p className="text-sm">
              <span className="font-medium">Rastreabilidade em dia.</span>{' '}
              <span className="text-muted-foreground">
                Nenhum padrão vence nos próximos 30 dias.
              </span>
            </p>
          </div>
        )}
      </div>

      <PanelFooterLink render={<Link to="/dashboard/standards" />}>
        Ver todos os padrões
      </PanelFooterLink>
    </Panel>
  )
}

function DashboardIndexMountMarker() {
  useMountEffect(() => {
    mark(DASHBOARD_INDEX_MOUNT_MARK)
  })

  return null
}

function DashboardIndexDataReadyMarker() {
  useMountEffect(() => {
    mark(DASHBOARD_INDEX_DATA_READY_MARK)
    measure(
      'dashboard:index:data-ready',
      DASHBOARD_INDEX_MOUNT_MARK,
      DASHBOARD_INDEX_DATA_READY_MARK,
    )
  })

  return null
}

function DashboardIndexFirstContentMarker() {
  useMountEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      mark(DASHBOARD_INDEX_FIRST_CONTENT_MARK)
      measure(
        'dashboard:index:first-content',
        DASHBOARD_INDEX_MOUNT_MARK,
        DASHBOARD_INDEX_FIRST_CONTENT_MARK,
      )
    })

    return () => window.cancelAnimationFrame(frame)
  })

  return null
}
