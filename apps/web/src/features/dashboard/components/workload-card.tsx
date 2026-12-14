import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import type { DashboardWorkload } from '@calibra-facil/client-runtime'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Card } from '@calibra-facil/ui/card'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { cn } from '@calibra-facil/ui/utils'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import {
  lastDayOfWindow,
  workloadBars,
} from '@/features/dashboard/home-insights'
import { workloadQueryOptions } from '@/features/dashboard/home-queries'

const BAR_AREA = 'h-24'

const OVERDUE_LINK = {
  to: '/dashboard/jobs',
  search: { due: 'overdue' },
} as const
const SOON_LINK = { to: '/dashboard/jobs', search: { due: 'soon' } } as const

function Figure({
  label,
  value,
  href,
}: {
  label: string
  value: number
  href?: string
}) {
  const number = (
    <span className="block font-semibold text-xl leading-7 tabular-nums">
      {value}
    </span>
  )
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-[0.8125rem] text-muted-foreground">{label}</dt>
      <dd>
        {href ? (
          <NavAnchor
            href={href}
            className="inline-block rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {number}
          </NavAnchor>
        ) : (
          number
        )}
      </dd>
    </div>
  )
}

export function WorkloadCard({
  organizationId,
  enabled,
}: {
  organizationId: string
  enabled: boolean
}) {
  const result = useQuery({ ...workloadQueryOptions(organizationId), enabled })
  const headingId = 'home-workload'
  const data = result.data

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        id={headingId}
        className="flex min-h-8 items-center text-sm font-semibold"
      >
        {t`Carga da equipe`}
      </h2>
      {result.isError && !data ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar a carga da equipe agora.`}
        </p>
      ) : !data ? (
        <Card size="sm" aria-busy="true" className="gap-3 p-4">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-24 w-full" />
        </Card>
      ) : (
        <WorkloadBody data={data} />
      )}
    </section>
  )
}

function WorkloadBody({ data }: { data: DashboardWorkload }) {
  const { bars, overdueShare } = workloadBars(data)
  const lastDay = lastDayOfWindow(data)
  const until = lastDay ? formatCalendarDate(lastDay, 'day-month') : ''
  const windowDays = data.windowDays
  const unassigned = t`Sem técnico`
  return (
    <Card size="sm" className="gap-0 overflow-hidden py-0">
      <dl className="grid grid-cols-2 gap-4 px-4 pt-4 sm:max-w-md">
        <Figure
          label={t`Vencem em 7 dias`}
          value={data.dueSoon}
          href={navViewHref(SOON_LINK)}
        />
        <Figure
          label={t`Aprovadas nos últimos ${windowDays} dias`}
          value={data.approvedRecent}
        />
      </dl>
      <figure className="px-4 pt-4 pb-3">
        <ol
          aria-label={t`Calibrações em aberto por dia de prazo`}
          className="grid grid-cols-9 items-end gap-1.5"
        >
          <li className="flex min-w-0 flex-col items-center gap-1">
            <NavAnchor
              href={navViewHref(OVERDUE_LINK)}
              aria-label={t`Atrasadas: ${data.overdue}`}
              className="flex w-full flex-col items-center gap-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span
                className={cn(
                  'text-xs font-medium tabular-nums',
                  data.overdue > 0
                    ? STATUS_TONE.critical.text
                    : 'text-muted-foreground',
                )}
              >
                {data.overdue}
              </span>
              <span className={cn('flex w-full items-end', BAR_AREA)}>
                <span
                  className={cn(
                    'w-full rounded-t-sm',
                    data.overdue > 0 ? STATUS_TONE.critical.dot : 'bg-border',
                  )}
                  style={{ height: `max(2px, ${overdueShare * 100}%)` }}
                />
              </span>
              <span className="w-full truncate text-center text-[0.6875rem] text-muted-foreground">
                {t`Atraso`}
              </span>
            </NavAnchor>
          </li>
          {bars.map((bar) => (
            <li
              key={bar.date}
              aria-label={`${bar.fullLabel}: ${bar.count}`}
              className="flex min-w-0 flex-col items-center gap-1"
            >
              <span
                aria-hidden
                className={cn(
                  'text-xs tabular-nums',
                  bar.count > 0
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {bar.count}
              </span>
              <span
                aria-hidden
                className={cn('flex w-full items-end', BAR_AREA)}
              >
                <span
                  className={cn(
                    'w-full rounded-t-sm',
                    bar.count === 0
                      ? 'bg-border'
                      : bar.today
                        ? STATUS_TONE.warning.dot
                        : 'bg-primary/72',
                  )}
                  style={{ height: `max(2px, ${bar.share * 100}%)` }}
                />
              </span>
              <span
                aria-hidden
                className={cn(
                  'flex w-full flex-col items-center text-[0.6875rem] leading-4',
                  bar.today
                    ? 'font-medium text-foreground'
                    : 'text-muted-foreground',
                )}
              >
                <span className="truncate">{bar.weekday}</span>
                <span className="tabular-nums">{bar.label}</span>
              </span>
            </li>
          ))}
        </ol>
        <figcaption className="mt-3 text-xs text-muted-foreground">
          {t`Calibrações em aberto por dia de prazo, de hoje a ${until}, e as que já passaram do prazo.`}
        </figcaption>
      </figure>
      {data.technicians.length > 0 ? (
        <div className="border-t">
          <Table density="compact" aria-label={t`Carga por técnico`}>
            <TableHeader>
              <TableRow>
                <TableHead className="ps-4">{t`Técnico`}</TableHead>
                <TableHead className="text-end max-sm:hidden">{t`Em aberto`}</TableHead>
                <TableHead className="text-end">{t`Atrasadas`}</TableHead>
                <TableHead className="text-end">{t`Vencem em 7 dias`}</TableHead>
                <TableHead className="pe-4 text-end max-sm:hidden">
                  {t`Aprovadas em ${windowDays} dias`}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.technicians.map((row) => (
                <TableRow key={row.technicianId ?? 'none'}>
                  <TableCell
                    className={cn(
                      'max-w-48 truncate ps-4',
                      !row.technicianId && 'text-muted-foreground',
                    )}
                  >
                    {row.technicianName ?? unassigned}
                  </TableCell>
                  <TableCell className="text-end tabular-nums max-sm:hidden">
                    {row.open}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-end tabular-nums',
                      row.overdue > 0 &&
                        cn('font-medium', STATUS_TONE.critical.text),
                    )}
                  >
                    {row.overdue}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {row.dueSoon}
                  </TableCell>
                  <TableCell className="pe-4 text-end tabular-nums max-sm:hidden">
                    {row.approvedRecent}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </Card>
  )
}
