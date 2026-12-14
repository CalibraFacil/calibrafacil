import type { ReactNode } from 'react'
import { ChevronRightIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Card } from '@calibra-facil/ui/card'
import { EmptyState } from '@calibra-facil/ui/empty'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import {
  byDueDate,
  groupByDay,
  withoutNearDeadline,
} from '@/features/dashboard/home-insights'
import type {
  HomeLink,
  HomeRowAction,
  HomeSection,
} from '@/features/dashboard/home-model'
import type { ListState, SectionLists } from '@/features/dashboard/home-lists'
import {
  JobRow,
  type HomeJob,
} from '@/features/dashboard/components/home-section'

const WINDOW_DAYS = 8

function actionForStatus(status: string): HomeRowAction {
  switch (status) {
    case 'REJECTED':
      return 'fix'
    case 'IN_PROGRESS':
      return 'continue'
    case 'DRAFT':
      return 'start'
    default:
      return 'open'
  }
}

function Row({
  job,
  primaryJobId,
  hideDue,
}: {
  job: HomeJob
  primaryJobId?: string
  hideDue?: boolean
}) {
  const action = actionForStatus(job.status)
  return (
    <JobRow
      job={job}
      action={action}
      showStatus={action === 'open'}
      hideDue={hideDue}
      primary={job.jobId === primaryJobId}
    />
  )
}

function Group({
  id,
  title,
  total,
  link,
  tone,
  children,
}: {
  id: string
  title: string
  total?: number
  link?: HomeLink
  tone?: 'critical' | 'warning'
  children: ReactNode
}) {
  const headingId = `home-mine-${id}`
  return (
    <li className="flex flex-col">
      <div className="flex min-h-10 items-center gap-2 bg-muted/48 px-4 py-1">
        <h3 id={headingId} className="text-sm font-medium">
          {title}
        </h3>
        {total !== undefined ? (
          <span
            className={cn(
              'text-sm tabular-nums',
              tone
                ? cn('font-medium', STATUS_TONE[tone].text)
                : 'text-muted-foreground',
            )}
          >
            {total}
          </span>
        ) : null}
        {link ? (
          <NavAnchor
            href={navViewHref(link)}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'ms-auto -me-2 text-muted-foreground hover:text-foreground',
            )}
          >
            {t`Ver todas`}
            <span className="sr-only">: {title}</span>
            <ChevronRightIcon aria-hidden />
          </NavAnchor>
        ) : null}
      </div>
      <ul className="divide-y border-t">{children}</ul>
    </li>
  )
}

function more(state: ListState<HomeJob>, shown: number): number {
  return Math.max(0, (state.total ?? 0) - shown)
}

export function MyCalibrations({
  sections,
  lists,
  primaryJobId,
}: {
  sections: readonly HomeSection[]
  lists: SectionLists
  primaryJobId?: string
}) {
  const today = labCalendarDayKey(new Date())
  const section = (id: string) => sections.find((entry) => entry.id === id)
  const returnedDef = section('returned')
  const overdueDef = section('overdue-mine')
  const soonDef = section('soon-mine')
  const returned = lists.jobs('returned')
  const overdue = lists.jobs('overdue-mine')
  const soon = lists.jobs('soon-mine')
  const inProgress = lists.jobs('in-progress')
  const drafts = lists.jobs('drafts')
  const loading =
    returned.loading || overdue.loading || soon.loading || inProgress.loading
  const failed = returned.error && overdue.error && soon.error

  const returnedRows = byDueDate(returned.rows).slice(0, returnedDef?.limit)
  const overdueRows = byDueDate(overdue.rows).slice(0, overdueDef?.limit)
  const soonRows = byDueDate(soon.rows).slice(0, soonDef?.limit)
  const laterRows = withoutNearDeadline(
    [...inProgress.rows, ...drafts.rows],
    today,
    WINDOW_DAYS,
  ).slice(0, 5)
  const empty =
    !loading &&
    !failed &&
    (returned.total ?? 0) === 0 &&
    (overdue.total ?? 0) === 0 &&
    (soon.total ?? 0) === 0 &&
    laterRows.length === 0

  const headingId = 'home-my-calibrations'
  const moreHidden =
    more(returned, returnedRows.length) +
    more(overdue, overdueRows.length) +
    more(soon, soonRows.length)

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        id={headingId}
        className="flex min-h-8 items-center text-sm font-semibold"
      >
        {t`Minhas calibrações`}
      </h2>
      {loading ? (
        <Card size="sm" aria-busy="true" className="overflow-hidden">
          <ul className="divide-y">
            {[0, 1, 2].map((key) => (
              <li
                key={key}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5"
              >
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-20" />
              </li>
            ))}
          </ul>
        </Card>
      ) : failed ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar suas calibrações agora.`}
        </p>
      ) : empty ? (
        <Card size="sm" className="p-4">
          <EmptyState
            size="sm"
            icon={CalibrationIcon}
            title={t`Nada na sua bancada`}
            description={t`Nenhuma calibração devolvida, atrasada ou com prazo nesta semana.`}
          />
        </Card>
      ) : (
        <Card size="sm" className="overflow-hidden">
          <ul className="divide-y">
            {returnedRows.length > 0 && returnedDef ? (
              <Group
                id="returned"
                title={returnedDef.title}
                total={returned.total}
                link={returnedDef.link}
                tone="critical"
              >
                {returnedRows.map((job) => (
                  <Row key={job.id} job={job} primaryJobId={primaryJobId} />
                ))}
              </Group>
            ) : null}
            {overdueRows.length > 0 && overdueDef ? (
              <Group
                id="overdue"
                title={overdueDef.title}
                total={overdue.total}
                link={overdueDef.link}
                tone="critical"
              >
                {overdueRows.map((job) => (
                  <Row key={job.id} job={job} primaryJobId={primaryJobId} />
                ))}
              </Group>
            ) : null}
            {soonRows.length > 0 && soonDef ? (
              <Group
                id="soon"
                title={soonDef.title}
                total={soon.total}
                link={soonDef.link}
              >
                {groupByDay(soonRows, today).map((day) => (
                  <li key={day.key}>
                    <p
                      className={cn(
                        'px-4 pt-2 text-xs',
                        day.key === today
                          ? cn('font-medium', STATUS_TONE.warning.text)
                          : 'text-muted-foreground',
                      )}
                    >
                      {day.label}
                    </p>
                    <ul className="divide-y">
                      {day.rows.map((job) => (
                        <Row
                          key={job.id}
                          job={job}
                          primaryJobId={primaryJobId}
                          hideDue
                        />
                      ))}
                    </ul>
                  </li>
                ))}
              </Group>
            ) : null}
            {laterRows.length > 0 ? (
              <Group id="later" title={t`Sem prazo nesta semana`}>
                {laterRows.map((job) => (
                  <Row key={job.id} job={job} primaryJobId={primaryJobId} />
                ))}
              </Group>
            ) : null}
          </ul>
          {moreHidden > 0 ? (
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              {t`Mais ${moreHidden} nas listas: abra "Ver todas" no grupo.`}
            </p>
          ) : null}
        </Card>
      )}
    </section>
  )
}
