import { useQuery } from '@tanstack/react-query'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { formatMoney, formatPercentPoints } from '@calibra-facil/shared/format'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import type { DashboardAudience } from '@/app/router/route-meta'
import {
  buildPipeline,
  dueTodayCount,
  qualityDecisionsPending,
  reviewCount,
} from '@/features/dashboard/dashboard-model'
import {
  HOME_FIGURES,
  type HomeFigureId,
  type HomeLens,
} from '@/features/dashboard/home-model'
import type { HomeCountOf } from '@/features/dashboard/home-counts'
import { billingReadySectionQueryOptions } from '@/features/dashboard/home-queries'
import { sumTotals, type SectionLists } from '@/features/dashboard/home-lists'
import type { DashboardStats } from '@/features/dashboard/queries'
import {
  HomeHero,
  type HeroFigure,
  type HeroSegment,
} from '@/features/dashboard/components/home-hero'
import {
  PipelineCard,
  ThroughputCard,
} from '@/features/dashboard/components/home-management'
import { financeOverviewQueryOptions } from '@/features/finance/queries'

/**
 * A linked figure of the hero: its number and link both come from
 * `HOME_FIGURES`, so the number is the total of the rows the link opens.
 */
function linkedFigure(
  id: HomeFigureId,
  label: string,
  countOf: HomeCountOf,
  urgency?: 'critical' | 'warning',
): HeroFigure {
  const value = countOf(id)
  return {
    id,
    label,
    value: value ?? '—',
    link: HOME_FIGURES[id].link,
    ...(urgency && value ? { tone: urgency } : {}),
  }
}

/** The open calibrations by stage: the strip's composition bar. */
function pipelineSegments(
  stages: ReturnType<typeof buildPipeline>['stages'],
): HeroSegment[] {
  return stages.map((stage) => ({
    id: stage.status,
    label: stage.label,
    count: stage.count,
    className: STATUS_TONE[stage.tone].dot,
    ...(stage.tone === 'critical' ? { tone: stage.tone } : {}),
  }))
}

function openBasis(open: number) {
  // The legend beside it lists "Devolvidas": the base counts them.
  return plural(open, {
    0: 'Base: 0 calibrações abertas',
    one: 'Base: # calibração aberta',
    other: 'Base: # calibrações abertas',
  })
}

/** The board shows the open work by stage: the doorway behind the bar. */
function boardDoorway() {
  return { href: '/dashboard/jobs?view=board', label: t`Abrir quadro` }
}

/**
 * The one number each role (and each owner/admin lens) opens on, spec §2.4,
 * with the figures it is made of. Offline it counts the device's records.
 * A figure links only to a list that shows exactly the rows it counts; "Em
 * aberto" (the board's open states) has no such list and is plain text.
 */
export function Hero({
  audience,
  lens,
  offline,
  stats,
  statsLoading,
  lists,
  countOf,
  enabled,
}: {
  audience: DashboardAudience
  lens: HomeLens
  offline: boolean
  stats: DashboardStats | undefined
  statsLoading: boolean
  lists: SectionLists
  countOf: HomeCountOf
  enabled: boolean
}) {
  if (offline) {
    if (audience === 'member') return null
    const returned = lists.jobs('device-returned')
    const inProgress = lists.jobs('device-in-progress')
    const drafts = lists.jobs('device-drafts')
    if (audience === 'operator') {
      const opened = lists.serviceOrders('device-so-opened')
      const ready = lists.serviceOrders('device-ready')
      return (
        <HomeHero
          label={t`OS neste dispositivo`}
          value={sumTotals([opened, ready]) ?? 0}
          loading={opened.loading || ready.loading}
          figures={[
            { id: 'opened', label: t`Abertas`, value: opened.total ?? 0 },
            { id: 'ready', label: t`Prontas`, value: ready.total ?? 0 },
            {
              id: 'bench',
              label: t`Calibrações em execução`,
              value: inProgress.total ?? 0,
            },
          ]}
        />
      )
    }
    return (
      <HomeHero
        label={t`Calibrações neste dispositivo`}
        value={sumTotals([returned, inProgress, drafts]) ?? 0}
        loading={returned.loading || inProgress.loading || drafts.loading}
        figures={[
          {
            id: 'returned',
            label: t`Devolvidas`,
            value: returned.total ?? 0,
            tone: returned.total ? 'critical' : undefined,
          },
          {
            id: 'in-progress',
            label: t`Em execução`,
            value: inProgress.total ?? 0,
          },
          { id: 'drafts', label: t`Rascunhos`, value: drafts.total ?? 0 },
        ]}
      />
    )
  }

  switch (audience) {
    case 'technician': {
      const returned = lists.jobs('returned')
      const inProgress = lists.jobs('in-progress')
      const drafts = lists.jobs('drafts')
      const evaluations = lists.serviceOrders('so-evaluation')
      const loading = returned.loading || inProgress.loading || drafts.loading
      const overdue = [
        ...returned.rows,
        ...inProgress.rows,
        ...drafts.rows,
      ].filter((job) => job.isOverdue)
      const firstOverdueId = overdue[0]?.jobId ?? ''
      const overdueCount = overdue.length
      return (
        <HomeHero
          label={t`Na sua bancada`}
          value={sumTotals([returned, inProgress, drafts]) ?? 0}
          loading={loading}
          figures={[
            {
              id: 'returned',
              label: t`Devolvidas`,
              value: returned.total ?? 0,
              tone: returned.total ? 'critical' : undefined,
              link: {
                to: '/dashboard/jobs',
                search: { status: 'REJECTED', technician: 'me' },
              },
            },
            {
              id: 'in-progress',
              label: t`Em execução`,
              value: inProgress.total ?? 0,
              link: {
                to: '/dashboard/jobs',
                search: { status: 'IN_PROGRESS', technician: 'me' },
              },
            },
            {
              id: 'drafts',
              label: t`Rascunhos`,
              value: drafts.total ?? 0,
              link: {
                to: '/dashboard/jobs',
                search: { status: 'DRAFT', technician: 'me' },
              },
            },
            {
              id: 'evaluations',
              label: t`Avaliações de OS`,
              value: evaluations.total ?? 0,
            },
          ]}
          aside={
            !loading && overdue.length > 0 ? (
              <span className={cn('font-medium', STATUS_TONE.critical.text)}>
                {overdue.length === 1
                  ? t`1 atrasada: ${firstOverdueId}`
                  : t`${overdueCount} atrasadas`}
              </span>
            ) : null
          }
        />
      )
    }
    case 'operator': {
      const triage = lists.requests('triage')
      const opened = lists.serviceOrders('so-opened')
      const awaiting = lists.serviceOrders('awaiting-customer')
      const ready = lists.serviceOrders('ready')
      return (
        <HomeHero
          label={t`Na entrada`}
          value={sumTotals([triage, opened]) ?? 0}
          loading={triage.loading || opened.loading}
          figures={[
            { id: 'triage', label: t`Solicitações`, value: triage.total ?? 0 },
            { id: 'opened', label: t`OS abertas`, value: opened.total ?? 0 },
            {
              id: 'awaiting',
              label: t`Aguardando cliente`,
              value: awaiting.total ?? 0,
            },
            { id: 'ready', label: t`Prontas`, value: ready.total ?? 0 },
          ]}
        />
      )
    }
    case 'member': {
      const pipeline = buildPipeline(
        stats?.statusBreakdown,
        countOf('jobsReturned'),
      )
      return (
        <HomeHero
          label={t`Calibrações em aberto`}
          value={pipeline.complete ? pipeline.open : '—'}
          loading={statsLoading}
          composition={
            pipeline.complete ? pipelineSegments(pipeline.stages) : undefined
          }
          figures={[
            {
              id: 'review',
              label: t`Em revisão`,
              value: stats ? reviewCount(stats) : 0,
            },
            {
              id: 'overdue',
              label: t`Atrasadas`,
              value: stats?.overdueJobs ?? 0,
              tone: stats?.overdueJobs ? 'critical' : undefined,
            },
            {
              id: 'month',
              label: t`Aprovadas no mês`,
              value: stats?.approvedThisMonth ?? 0,
            },
          ]}
        />
      )
    }
    case 'manager':
      return (
        <ManagerHero
          lens={lens}
          stats={stats}
          loading={statsLoading}
          countOf={countOf}
          enabled={enabled}
        />
      )
  }
}

/** The figures of "Aguardando sua decisão", in the order of the sections. */
const REVIEW_FIGURES = [
  ['jobsInReview', msg`Calibrações em revisão`],
  ['renderFailed', msg`Falhas de emissão`, 'critical'],
  ['methodsApproval', msg`Métodos em aprovação`],
  ['ncWithoutDisposition', msg`NC sem disposição`, 'critical'],
  ['capaVerification', msg`CAPA em verificação`],
  ['competences', msg`Competências`],
] as const satisfies ReadonlyArray<
  readonly [HomeFigureId, MessageDescriptor, ('critical' | 'warning')?]
>

function ManagerHero({
  lens,
  stats,
  loading,
  countOf,
  enabled,
}: {
  lens: HomeLens
  stats: DashboardStats | undefined
  loading: boolean
  countOf: HomeCountOf
  enabled: boolean
}) {
  const breakdown = (status: string) =>
    stats?.statusBreakdown.find((item) => item.status === status)?.count ?? 0
  switch (lens) {
    case 'review': {
      const figures = REVIEW_FIGURES.map(([id, label, urgency]) =>
        linkedFigure(id, i18n._(label), countOf, urgency),
      )
      const total = REVIEW_FIGURES.reduce(
        (sum, [id]) => sum + (countOf(id) ?? 0),
        0,
      )
      return (
        <HomeHero
          label={t`Aguardando sua decisão`}
          labelHint={t`Soma todas as filas de decisão do laboratório. Calibrações que você executou ou enviou para revisão entram na conta, mas precisam de outro aprovador.`}
          value={total}
          loading={loading}
          figures={figures}
        />
      )
    }
    case 'operation': {
      const pipeline = buildPipeline(
        stats?.statusBreakdown,
        countOf('jobsReturned'),
      )
      return (
        <HomeHero
          label={t`Em execução`}
          value={breakdown('IN_PROGRESS')}
          loading={loading}
          composition={
            pipeline.complete ? pipelineSegments(pipeline.stages) : undefined
          }
          basis={pipeline.complete ? openBasis(pipeline.open) : undefined}
          doorway={boardDoorway()}
          figures={[
            linkedFigure('jobsInReview', t`Em revisão`, countOf),
            linkedFigure('overdueJobs', t`Atrasadas`, countOf, 'critical'),
            {
              id: 'today',
              label: t`Vencem hoje`,
              value: stats ? dueTodayCount(stats) : 0,
              tone: stats && dueTodayCount(stats) ? 'warning' : undefined,
            },
          ]}
        />
      )
    }
    case 'finance':
      return <FinanceHero enabled={enabled} />
    case 'quality': {
      // The aggregate's other parts; NC is the NC list's own count.
      const pending = stats ? qualityDecisionsPending(stats) : null
      const nc = countOf('ncWithoutDisposition')
      const charts = pending?.controlCharts ?? 0
      return (
        <HomeHero
          label={t`Decisões de qualidade pendentes`}
          value={
            (nc ?? 0) +
            (pending?.capas ?? 0) +
            charts +
            (pending?.proficiencyPlan ?? 0)
          }
          loading={loading}
          figures={[
            linkedFigure(
              'ncWithoutDisposition',
              t`NC sem disposição`,
              countOf,
              'critical',
            ),
            linkedFigure('capaOverdue', t`CAPA atrasadas`, countOf, 'critical'),
            {
              // No link: the charts register opens every chart, not only
              // the ones signalling.
              id: 'spc',
              label: t`Cartas com sinal`,
              value: charts,
              tone: charts ? 'critical' : undefined,
            },
            linkedFigure(
              'ptPlanOverdue',
              t`Plano de EP atrasado`,
              countOf,
              'critical',
            ),
          ]}
        />
      )
    }
    case 'management': {
      const pipeline = buildPipeline(
        stats?.statusBreakdown,
        countOf('jobsReturned'),
      )
      const decided =
        (stats?.approvedThisMonth ?? 0) + (stats?.rejectedThisMonth ?? 0)
      return (
        <HomeHero
          label={t`Atrasadas`}
          value={stats?.overdueJobs ?? 0}
          loading={loading}
          figures={[
            {
              id: 'today',
              label: t`Vencem hoje`,
              value: stats ? dueTodayCount(stats) : 0,
              tone: stats && dueTodayCount(stats) ? 'warning' : undefined,
            },
            {
              id: 'week',
              label: t`Próximos 7 dias`,
              value: stats?.dueNextSevenDays ?? 0,
            },
            {
              id: 'open',
              label: t`Em aberto`,
              value: pipeline.complete ? pipeline.open : '—',
            },
            {
              id: 'approved',
              label: t`Aprovadas no mês`,
              value: stats?.approvedThisMonth ?? 0,
            },
            {
              id: 'rate',
              label: t`Aprovação no mês`,
              value:
                decided > 0
                  ? formatPercentPoints(stats?.approvalRate ?? 0, {
                      maxDecimals: 1,
                    })
                  : '—',
            },
          ]}
        />
      )
    }
  }
}

function FinanceHero({ enabled }: { enabled: boolean }) {
  const ready = useQuery({ ...billingReadySectionQueryOptions(), enabled })
  const overview = useQuery({ ...financeOverviewQueryOptions(), enabled })
  const rows = ready.data?.data ?? []
  const readyCents = rows.reduce((sum, row) => sum + row.amountCents, 0)
  const totals = overview.data?.totals
  const counts = overview.data?.counts
  return (
    <HomeHero
      label={t`Pronto para faturar`}
      value={formatMoney(readyCents)}
      loading={ready.isPending}
      figures={[
        {
          id: 'orders',
          label: t`OS prontas`,
          value: rows.length,
          link: {
            to: '/dashboard/finance/billing-readiness',
            search: { status: 'READY' },
          },
        },
        // Plain numbers: the receivables and ERP pages open every document
        // and export, not only the ones these figures count.
        {
          id: 'open',
          label: t`A receber`,
          value: totals ? formatMoney(totals.openCents) : '—',
        },
        {
          id: 'overdue',
          label: t`Cobranças vencidas`,
          value: counts?.overdueDocuments ?? '—',
          tone: counts?.overdueDocuments ? 'critical' : undefined,
        },
        {
          id: 'erp',
          label: t`Exportações ERP pendentes`,
          value: overview.data?.pendingExports ?? '—',
        },
      ]}
    />
  )
}

export function ManagementPanels({
  stats,
  loading,
  countOf,
}: {
  stats: DashboardStats | undefined
  loading: boolean
  countOf: HomeCountOf
}) {
  const pipeline = buildPipeline(
    stats?.statusBreakdown,
    countOf('jobsReturned'),
  )
  return (
    <>
      <PipelineCard
        stages={pipeline.stages}
        issuing={pipeline.issuing}
        open={pipeline.complete ? pipeline.open : undefined}
        loading={loading}
      />
      <ThroughputCard data={stats} loading={loading} />
    </>
  )
}
