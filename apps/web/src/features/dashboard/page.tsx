import { Fragment, useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, RefreshCwIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useSession } from '@calibra-facil/auth/client'
import { getLabCalendarDay } from '@calibra-facil/shared/calendar-date'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Card } from '@calibra-facil/ui/card'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { navAudienceFor, type DashboardAudience } from '@/app/router/route-meta'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  availableLenses,
  homeLensLabel,
  homeLayoutFor,
  mostUrgentJob,
  offlineHomeLayout,
  greeting,
  HOME_FIGURES,
  rowActionLabel,
  type HomeFigureId,
  type HomeLayout,
  type HomeSection as HomeSectionDef,
} from '@/features/dashboard/home-model'
import { useHomeFigureCounts } from '@/features/dashboard/home-counts'
import { useHomeLens } from '@/features/dashboard/home-lens'
import {
  useSectionLists,
  type SectionLists,
} from '@/features/dashboard/home-lists'
import {
  billingReadySectionQueryOptions,
  visitsSectionQueryOptions,
} from '@/features/dashboard/home-queries'
import { useDashboardIndexData } from '@/features/dashboard/queries'
import {
  BillingRow,
  HomeSection,
  JobRow,
  RequestRow,
  ServiceOrderRow,
  StandardRow,
  VisitRow,
  type HomeBillingItem,
  type HomeJob,
  type HomeVisit,
} from '@/features/dashboard/components/home-section'
import { HomeQueueLinks } from '@/features/dashboard/components/home-hero'
import {
  Hero,
  ManagementPanels,
} from '@/features/dashboard/components/home-heroes'
import { MemberRecords } from '@/features/dashboard/components/home-member'
import { MyCalibrations } from '@/features/dashboard/components/my-calibrations'
import { RequestProgressSection } from '@/features/dashboard/components/request-progress'
import { WorkloadCard } from '@/features/dashboard/components/workload-card'
import { HomeNotices } from '@/features/dashboard/components/home-notices'
import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { useFinanceModuleAvailable } from '@/hooks/use-finance-access'
import { jobRouteId } from '@/lib/route-identifiers'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

const DASHBOARD_INDEX_MOUNT_MARK = 'dashboard:index:mount'
const DASHBOARD_INDEX_FIRST_CONTENT_MARK = 'dashboard:index:first-content'

function isToday(iso: string | null, now: Date) {
  if (!iso) return false
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return false
  const day = getLabCalendarDay(new Date(time))
  const today = getLabCalendarDay(now)
  return (
    day.year === today.year &&
    day.month === today.month &&
    day.day === today.day
  )
}

function mark(name: string) {
  if (typeof window === 'undefined' || !window.performance) return
  window.performance.mark(name)
}

export function DashboardIndex() {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const { data: session } = useSession()
  const queryClient = useQueryClient()
  const role = useCurrentRole()
  const isManager = useIsLabManager()
  const financeAvailable = useFinanceModuleAvailable()
  const offline = useDesktopCloudOnlyUnavailable()
  const audience = navAudienceFor(role, isManager)
  const userId = session?.user.id
  const organizationId = activeOrganizationId ?? 'no-org'
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching

  const lenses = availableLenses(isManager && financeAvailable)
  const [lens, setLens] = useHomeLens(userId, lenses)
  const onlineLayout = homeLayoutFor(audience, lens)
  const offlineLayout = offline
    ? offlineHomeLayout(audience, onlineLayout)
    : null
  const layout: HomeLayout = offlineLayout
    ? { sections: offlineLayout.sections, queueLinks: [], notices: false }
    : onlineLayout

  const stats = useDashboardIndexData({
    activeOrganizationId,
    enabled: enabled && !offline,
  })
  const lists = useSectionLists(layout.sections, {
    organizationId,
    userId,
    enabled,
  })
  const figureIds: HomeFigureId[] = offline
    ? []
    : audience === 'manager'
      ? HOME_FIGURE_IDS
      : audience === 'member'
        ? ['jobsReturned']
        : []
  const countOf = useHomeFigureCounts(figureIds, {
    stats: offline ? undefined : stats.data,
    organizationId,
    userId,
    enabled: enabled && !offline,
  })

  const [refreshMessage, setRefreshMessage] = useState('')
  async function refresh() {
    await queryClient.refetchQueries({ type: 'active' })
    const time = formatInstant(new Date(), 'time')
    setRefreshMessage(t`Dados atualizados às ${time}`)
  }

  const firstName = session?.user.name?.trim().split(/\s+/)[0]
  const salutation = greeting()
  const title = firstName ? t`${salutation}, ${firstName}` : t`Meu trabalho`
  const updatedAt = stats.dataUpdatedAt
    ? formatInstant(new Date(stats.dataUpdatedAt), 'time')
    : null
  const meta: PageMetaItem[] = [
    {
      id: 'today',
      label: formatInstant(new Date(), 'weekday-day-month'),
    },
    ...(offline
      ? [{ id: 'offline', label: t`Sem conexão`, tone: 'warning' as const }]
      : updatedAt
        ? [{ id: 'updated', label: t`Atualizado às ${updatedAt}` }]
        : []),
  ]

  const showLenses = audience === 'manager' && !offline
  const technicianNext =
    audience === 'technician' || offline
      ? mostUrgentJob<HomeJob>({
          returned: lists.jobs('returned', 'device-returned').rows,
          inProgress: lists.jobs('in-progress', 'device-in-progress').rows,
          drafts: lists.jobs('drafts', 'device-drafts').rows,
        })
      : null

  return (
    <PageContainer width="wide">
      <HomeMountMarker />
      <PageHeader
        title={title}
        meta={meta}
        actions={[
          {
            label: t`Atualizar`,
            icon: RefreshCwIcon,
            onClick: () => void refresh(),
          },
        ]}
        primaryAction={
          <PrimaryAction audience={audience} next={technicianNext} />
        }
        tabs={
          showLenses ? (
            <PageTabs
              aria-label={t`Lente`}
              value={lens}
              onValueChange={(value) => {
                const picked = lenses.find((candidate) => candidate === value)
                if (picked) setLens(picked)
              }}
              items={lenses.map((value) => ({
                value,
                label: homeLensLabel(value),
                id: `home-lens-${value}`,
                controls: 'home-lens-panel',
              }))}
            />
          ) : undefined
        }
      />
      <p className="sr-only" role="status" aria-live="polite">
        {refreshMessage}
      </p>

      {offlineLayout ? (
        <Alert variant="warning">
          <AlertTitle>{t`Sem conexão com a nuvem`}</AlertTitle>
          <AlertDescription>
            {audience === 'operator'
              ? t`Mostrando as calibrações e ordens de serviço que estão neste dispositivo, de toda a equipe: offline não dá para separar as atribuídas a você. O que for salvo aqui sincroniza ao reconectar.`
              : t`Mostrando as calibrações que estão neste dispositivo, de toda a equipe: offline não dá para separar as atribuídas a você. O que for salvo aqui sincroniza ao reconectar.`}
          </AlertDescription>
        </Alert>
      ) : null}

      <div
        id={showLenses ? 'home-lens-panel' : undefined}
        role={showLenses ? 'tabpanel' : undefined}
        aria-labelledby={showLenses ? `home-lens-${lens}` : undefined}
        className="flex flex-col gap-6"
      >
        <Hero
          audience={audience}
          lens={lens}
          offline={offline}
          stats={stats.data}
          statsLoading={!stats.data && stats.isPending && !offline}
          lists={lists}
          countOf={countOf}
          enabled={enabled && !offline}
        />

        <div className="flex flex-col gap-6 xl:grid xl:grid-cols-[minmax(0,1fr)_24rem] xl:items-start">
          <div className="flex min-w-0 flex-col gap-6">
            {layout.workload ? (
              <WorkloadCard
                organizationId={organizationId}
                enabled={enabled && !offline}
              />
            ) : null}
            {layout.myCalibrations ? (
              <MyCalibrations
                sections={layout.sections}
                lists={lists}
                primaryJobId={technicianNext?.job.jobId}
              />
            ) : null}
            {layout.sections
              .filter((section) => section.column === 'main')
              .map((section) => (
                <Fragment key={section.id}>
                  <SectionView
                    section={section}
                    lists={lists}
                    readOnly={audience === 'member'}
                    primaryJobId={technicianNext?.job.jobId}
                    enabled={enabled && !offline}
                    organizationId={organizationId}
                  />
                  {layout.requestProgress && section.id === 'triage' ? (
                    <RequestProgressSection
                      organizationId={organizationId}
                      enabled={enabled && !offline}
                    />
                  ) : null}
                </Fragment>
              ))}
            {audience === 'manager' && lens === 'management' && !offline ? (
              <ManagementPanels
                stats={stats.data}
                loading={!stats.data}
                countOf={countOf}
              />
            ) : null}
            {audience === 'member' && !offline ? (
              <MemberRecords userId={userId} organizationId={organizationId} />
            ) : null}
          </div>

          <aside
            aria-label={t`Contexto`}
            className="flex min-w-0 flex-col gap-6"
          >
            {layout.sections
              .filter((section) => section.column === 'side')
              .map((section) => (
                <SectionView
                  key={section.id}
                  section={section}
                  lists={lists}
                  readOnly={audience === 'member'}
                  enabled={enabled && !offline}
                  organizationId={organizationId}
                />
              ))}
            <HomeQueueLinks
              title={layout.queueLinksTitle ?? t`Filas`}
              queues={layout.queueLinks}
              countOf={(queue) =>
                queue.figure ? countOf(queue.figure) : undefined
              }
            />
            {layout.notices ? (
              <HomeNotices
                organizationKey={organizationId}
                enabled={enabled && !offline}
              />
            ) : null}
            {offlineLayout && offlineLayout.onlineOnly.length > 0 ? (
              <OnlineOnlyNote titles={offlineLayout.onlineOnly} />
            ) : null}
          </aside>
        </div>
      </div>
    </PageContainer>
  )
}

function HomeMountMarker() {
  useMountEffect(() => {
    mark(DASHBOARD_INDEX_MOUNT_MARK)
    const frame = window.requestAnimationFrame(() => {
      mark(DASHBOARD_INDEX_FIRST_CONTENT_MARK)
    })
    return () => window.cancelAnimationFrame(frame)
  })
  return null
}

function PrimaryAction({
  audience,
  next,
}: {
  audience: DashboardAudience
  next: ReturnType<typeof mostUrgentJob<HomeJob>>
}): ReactNode {
  if (next && audience !== 'member') {
    return (
      <Link
        to="/dashboard/jobs/$id/execute"
        params={{ id: jobRouteId(next.job) }}
        preload="intent"
        className={buttonVariants()}
      >
        {rowActionLabel(next.action)}{' '}
        <span className="font-mono text-xs tabular-nums">{next.job.jobId}</span>
      </Link>
    )
  }
  if (audience === 'operator') {
    return (
      <Link to="/dashboard/service-orders/new" className={buttonVariants()}>
        <PlusIcon />
        {t`Nova OS`}
      </Link>
    )
  }
  return null
}

const HOME_FIGURE_IDS: HomeFigureId[] = Object.keys(HOME_FIGURES).filter(
  (id): id is HomeFigureId => id in HOME_FIGURES,
)

function SectionView({
  section,
  lists,
  readOnly,
  primaryJobId,
  enabled,
  organizationId,
}: {
  section: HomeSectionDef
  lists: SectionLists
  readOnly: boolean
  primaryJobId?: string
  enabled: boolean
  organizationId: string
}) {
  const common = {
    id: section.id,
    title: section.title,
    urgency: section.urgency,
    link: section.linked === false ? undefined : section.link,
  }
  switch (section.source.kind) {
    case 'jobs': {
      const state = lists.jobs(section.id)
      const mixed = 'due' in section.link.search
      return (
        <HomeSection {...common} {...state}>
          {state.rows.slice(0, section.limit).map((job) => (
            <JobRow
              key={job.id}
              job={job}
              action={section.action}
              showStatus={mixed}
              readOnly={readOnly}
              primary={job.jobId === primaryJobId}
            />
          ))}
        </HomeSection>
      )
    }
    case 'serviceOrders': {
      const state = lists.serviceOrders(section.id)
      return (
        <HomeSection {...common} {...state}>
          {state.rows.slice(0, section.limit).map((order) => (
            <ServiceOrderRow
              key={order.id}
              order={order}
              action={section.action}
              readOnly={readOnly}
            />
          ))}
        </HomeSection>
      )
    }
    case 'requests': {
      const state = lists.requests(section.id)
      return (
        <HomeSection {...common} {...state}>
          {state.rows.slice(0, section.limit).map((request) => (
            <RequestRow
              key={request.id}
              request={request}
              readOnly={readOnly}
            />
          ))}
        </HomeSection>
      )
    }
    case 'standards': {
      const state = lists.standards(section.id)
      return (
        <HomeSection {...common} {...state} emptyText={t`nenhum padrão.`}>
          {state.rows.slice(0, section.limit).map((standard) => (
            <StandardRow key={standard.id} standard={standard} />
          ))}
        </HomeSection>
      )
    }
    case 'visitsToday':
      return (
        <VisitsSection
          section={section}
          scope={section.source.scope}
          organizationId={organizationId}
          enabled={enabled}
        />
      )
    case 'billingReady':
      return (
        <BillingSection
          section={section}
          readOnly={readOnly}
          enabled={enabled}
        />
      )
  }
}

function VisitsSection({
  section,
  scope,
  organizationId,
  enabled,
}: {
  section: HomeSectionDef
  scope: 'mine' | 'unit'
  organizationId: string
  enabled: boolean
}) {
  const result = useQuery({
    ...visitsSectionQueryOptions(organizationId, scope),
    enabled,
  })
  const now = new Date()
  const today: HomeVisit[] = (result.data?.data ?? [])
    .filter(
      (visit) =>
        visit.status !== 'CANCELLED' &&
        visit.status !== 'COMPLETED' &&
        isToday(visit.scheduledAt, now),
    )
    .sort((a, b) => (a.scheduledAt ?? '').localeCompare(b.scheduledAt ?? ''))
  return (
    <HomeSection
      id={section.id}
      title={section.title}
      link={undefined}
      total={result.data ? today.length : undefined}
      loading={result.isPending}
      error={result.isError && !result.data}
      emptyText={t`nenhuma visita marcada.`}
    >
      {today.slice(0, section.limit).map((visit) => (
        <VisitRow key={visit.id} visit={visit} />
      ))}
    </HomeSection>
  )
}

function BillingSection({
  section,
  readOnly,
  enabled,
}: {
  section: HomeSectionDef
  readOnly: boolean
  enabled: boolean
}) {
  const result = useQuery({ ...billingReadySectionQueryOptions(), enabled })
  const rows: HomeBillingItem[] = result.data?.data ?? []
  return (
    <HomeSection
      id={section.id}
      title={section.title}
      link={section.link}
      total={result.data ? rows.length : undefined}
      loading={result.isPending}
      error={result.isError && !result.data}
      emptyText={t`nenhuma OS pronta.`}
      footnote={t`Calibrações avulsas aprovadas também podem ser faturadas pela página Pronto para faturar.`}
    >
      {rows.slice(0, section.limit).map((item) => (
        <BillingRow key={item.serviceOrderId} item={item} readOnly={readOnly} />
      ))}
    </HomeSection>
  )
}

function OnlineOnlyNote({ titles }: { titles: readonly string[] }) {
  return (
    <section aria-labelledby="home-online-only" className="flex flex-col gap-2">
      <h2
        id="home-online-only"
        className="flex min-h-8 items-center text-sm font-semibold"
      >
        {t`Disponível online`}
      </h2>
      <Card size="sm" className="p-4">
        <p className="text-sm text-muted-foreground">{titles.join(' · ')}</p>
      </Card>
    </section>
  )
}
