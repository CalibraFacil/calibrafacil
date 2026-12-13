import { cloneElement, type ReactElement, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRightIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import {
  CALIBRATION_REQUEST_STATUS,
  REFERENCE_STANDARD_STATUS,
  VISIT_STATUS,
} from '@calibra-facil/schemas/machines'
import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Card } from '@calibra-facil/ui/card'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import {
  daysSince,
  formatAge,
  opensBench,
  rowActionLabel,
  type HomeLink,
  type HomeRowAction,
} from '@/features/dashboard/home-model'
import {
  daysUntil,
  formatDueDate,
  formatStandardDue,
  isStandardExpired,
  jobTitle,
} from '@/features/dashboard/dashboard-model'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { jobRouteId } from '@/lib/route-identifiers'
import type { calibraApi } from '@/utils/api'
import { STATUS_HELP } from '@/lib/status-help'

type ListRow<T extends (...args: never[]) => Promise<{ data: unknown[] }>> =
  Awaited<ReturnType<T>>['data'][number]

export type HomeJob = ListRow<typeof calibraApi.jobs.list>
export type HomeServiceOrder = ListRow<typeof calibraApi.serviceOrders.list>
export type HomeRequest = ListRow<typeof calibraApi.calibrationRequests.list>
export type HomeStandard = ListRow<typeof calibraApi.standards.list>
export type HomeVisit = ListRow<typeof calibraApi.visits.list>
export type HomeBillingItem = ListRow<
  typeof calibraApi.finance.listBillingReadiness
>

const ROW_CLASS = 'flex min-h-14 items-center gap-3 px-4 py-2.5'
const ROW_LINK_CLASS =
  'min-w-0 flex-1 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring'

/**
 * One section of Meu trabalho: a heading with its count and "Ver todos" (the
 * exact list the rows come from), then the first rows in a card. An empty
 * section collapses to one quiet line ("Rascunhos: nada aguardando você."),
 * with no heading block and no "Ver todos" to an empty list (spec §2.4).
 */
export function HomeSection({
  id,
  title,
  total,
  urgency,
  link,
  loading,
  error,
  emptyText = t`nada aguardando você.`,
  children,
  footnote,
}: {
  id: string
  title: string
  /** The list total (more than the rows shown); `undefined` while loading. */
  total: number | undefined
  urgency?: 'critical' | 'warning'
  /** "Ver todos"; none when no list shows exactly these rows. */
  link: HomeLink | undefined
  loading: boolean
  error: boolean
  emptyText?: string
  /** The rows (`<li>`s); nothing when the section is empty. */
  children?: ReactNode
  footnote?: ReactNode
}) {
  const headingId = `home-${id}`
  const isEmpty = !loading && !error && (total ?? 0) === 0
  const countTone =
    urgency && total && total > 0 ? STATUS_TONE[urgency].text : undefined

  if (isEmpty) {
    return (
      <section aria-labelledby={headingId}>
        <p className="flex min-h-8 items-center text-sm text-muted-foreground">
          <span>
            <span id={headingId}>{title}</span>: {emptyText}
          </span>
        </p>
      </section>
    )
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center gap-2">
        <h2 id={headingId} className="text-sm font-semibold">
          {title}
        </h2>
        {total !== undefined && total > 0 ? (
          <span
            className={cn(
              'text-sm tabular-nums',
              countTone
                ? cn('font-medium', countTone)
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
            {t`Ver todos`}
            <span className="sr-only">: {title}</span>
            <ChevronRightIcon aria-hidden />
          </NavAnchor>
        ) : null}
      </div>
      {loading ? (
        <Card size="sm" aria-busy="true" className="overflow-hidden">
          <ul className="divide-y">
            {[0, 1].map((key) => (
              <li key={key} className={ROW_CLASS}>
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
                <Skeleton className="h-8 w-20" />
              </li>
            ))}
          </ul>
        </Card>
      ) : error ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar esta fila agora.`}
        </p>
      ) : (
        <Card size="sm" className="overflow-hidden">
          <ul className="divide-y">{children}</ul>
          {footnote ? (
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              {footnote}
            </p>
          ) : null}
        </Card>
      )}
    </section>
  )
}

/** The row's one command, as a link to the page that runs it. */
function rowActionClass(primary?: boolean) {
  return cn(
    buttonVariants({ size: 'sm', variant: primary ? 'default' : 'outline' }),
    'shrink-0',
  )
}

function RowAction({
  label,
  render,
  primary,
}: {
  label: string
  render: ReactElement<{ className?: string; children?: ReactNode }>
  primary?: boolean
}) {
  return cloneElement(render, { className: rowActionClass(primary) }, label)
}

function Trailing({
  children,
  tone,
}: {
  children: ReactNode
  tone?: 'critical' | 'warning'
}) {
  return (
    <span
      className={cn(
        'shrink-0 text-end text-xs tabular-nums max-sm:hidden',
        tone
          ? cn('font-medium', STATUS_TONE[tone].text)
          : 'text-muted-foreground',
      )}
    >
      {children}
    </span>
  )
}

function RowText({
  code,
  title,
  meta,
}: {
  code?: string | null
  title: string
  meta?: ReactNode
}) {
  return (
    <>
      <span className="flex min-w-0 items-center gap-2">
        {code ? (
          <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
            {code}
          </span>
        ) : null}
        <span className="min-w-0 truncate text-sm font-medium">{title}</span>
      </span>
      {meta ? (
        <span className="mt-0.5 block truncate text-xs text-muted-foreground">
          {meta}
        </span>
      ) : null}
    </>
  )
}

/** A calibration row; the button opens the bench or the record. */
export function JobRow({
  job,
  action,
  showStatus,
  readOnly,
  primary,
}: {
  job: HomeJob
  action: HomeRowAction
  /** Mixed-status sections (due-date queues) say the status. */
  showStatus?: boolean
  readOnly?: boolean
  primary?: boolean
}) {
  const id = jobRouteId(job)
  const due = formatDueDate(job.dueDate, job.isOverdue)
  const dueTone = job.isOverdue
    ? 'critical'
    : daysUntil(job.dueDate) === 0
      ? 'warning'
      : undefined
  const methodName = job.methodName
  const methodVersion = job.methodVersion
  const method = methodName
    ? methodVersion
      ? t`${methodName} rev. ${methodVersion}`
      : methodName
    : null
  const bench = opensBench(action)
  const customer = job.customerName ?? t`Cliente não informado`
  // Mixed-status rows (due-date queues, often the narrow side column) keep
  // line 1 for the code and the instrument, the lateness on line 2 after the
  // customer, and the status badge at the end of the row. Their command is
  // "Abrir", the row link itself, so the badge takes the button's place.
  const dueInline = Boolean(showStatus && job.dueDate)
  const statusAtEnd = Boolean(showStatus)
  const hideAction = readOnly || (statusAtEnd && action === 'open')

  return (
    <li className={ROW_CLASS}>
      <Link
        to="/dashboard/jobs/$id"
        params={{ id }}
        preload="intent"
        className={ROW_LINK_CLASS}
      >
        <RowText
          code={job.jobId}
          title={jobTitle(job)}
          meta={
            dueInline ? (
              <span className="flex min-w-0 gap-1">
                <span className="min-w-0 truncate">{customer}</span>
                <span
                  className={cn(
                    'shrink-0 tabular-nums',
                    dueTone && cn('font-medium', STATUS_TONE[dueTone].text),
                  )}
                >
                  {` · ${due.charAt(0).toLowerCase()}${due.slice(1)}`}
                </span>
              </span>
            ) : (
              [customer, method].filter(Boolean).join(' · ')
            )
          }
        />
      </Link>
      {job.dueDate && !dueInline ? (
        <Trailing tone={dueTone}>{due}</Trailing>
      ) : null}
      {statusAtEnd ? (
        <JobStatusBadge status={job.status} className="shrink-0" />
      ) : null}
      {hideAction ? null : bench ? (
        <RowAction
          primary={primary}
          label={rowActionLabel(action)}
          render={
            <Link
              to="/dashboard/jobs/$id/execute"
              params={{ id }}
              preload="intent"
            />
          }
        />
      ) : action === 'review' ? (
        // Reviewing happens in the decision queue, opened on this calibration.
        <RowAction
          primary={primary}
          label={rowActionLabel(action)}
          render={
            <Link
              to="/dashboard/review"
              search={{ tab: 'calibrations', item: job.jobId }}
            />
          }
        />
      ) : (
        <RowAction
          primary={primary}
          label={rowActionLabel(action)}
          render={<Link to="/dashboard/jobs/$id" params={{ id }} />}
        />
      )}
    </li>
  )
}

export function ServiceOrderRow({
  order,
  action,
  readOnly,
}: {
  order: HomeServiceOrder
  action: HomeRowAction
  readOnly?: boolean
}) {
  const since =
    action === 'quote'
      ? formatAge(daysSince(order.quotedAt ?? order.openedAt))
      : formatAge(daysSince(order.openedAt))
  const waiting = action === 'quote' ? t`orçamento enviado` : t`aberta`
  const params = { publicId: order.publicId }

  return (
    <li className={ROW_CLASS}>
      <Link
        to="/dashboard/service-orders/$publicId"
        params={params}
        preload="intent"
        className={ROW_LINK_CLASS}
      >
        <RowText
          code={order.serviceOrderNumber}
          title={order.assetName}
          meta={[order.customerName, order.responsibleTechnicianName]
            .filter(Boolean)
            .join(' · ')}
        />
      </Link>
      {since ? <Trailing>{t`${waiting} ${since}`}</Trailing> : null}
      {readOnly ? null : (
        <RowAction
          label={rowActionLabel(action)}
          render={
            <Link to="/dashboard/service-orders/$publicId" params={params} />
          }
        />
      )}
    </li>
  )
}

export function RequestRow({
  request,
  readOnly,
}: {
  request: HomeRequest
  readOnly?: boolean
}) {
  const params = { id: String(request.id) }
  const age = formatAge(daysSince(request.submittedAt))
  const itemCount = request.itemCount
  return (
    <li className={ROW_CLASS}>
      <Link
        to="/dashboard/requests/$id"
        params={params}
        preload="intent"
        className={ROW_LINK_CLASS}
      >
        <RowText
          title={request.customerName}
          meta={[
            plural(itemCount, {
              0: '0 instrumentos',
              one: '# instrumento',
              other: '# instrumentos',
            }),
            request.submittedByName,
            CALIBRATION_REQUEST_STATUS.label(request.status),
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </Link>
      {age ? <Trailing>{t`recebida ${age}`}</Trailing> : null}
      {readOnly ? null : (
        <RowAction
          label={rowActionLabel('triage')}
          render={<Link to="/dashboard/requests/$id" params={params} />}
        />
      )}
    </li>
  )
}

export function StandardRow({ standard }: { standard: HomeStandard }) {
  const due = formatStandardDue(standard.nextCalibrationDate ?? null)
  const oot = standard.status === 'OUT_OF_TOLERANCE'
  return (
    <li className={ROW_CLASS}>
      <Link
        to="/dashboard/standards/$id"
        params={{ id: standardRouteId(standard) }}
        preload="intent"
        className={ROW_LINK_CLASS}
      >
        <RowText
          title={standard.name}
          meta={
            <span className="font-mono tabular-nums">
              {standard.serialNumber}
            </span>
          }
        />
      </Link>
      {oot ? (
        <StatusBadge
          tone={REFERENCE_STANDARD_STATUS.tone(standard.status)}
          description={STATUS_HELP.referenceStandard[standard.status]}
        >
          {REFERENCE_STANDARD_STATUS.label(standard.status)}
        </StatusBadge>
      ) : (
        <span
          className={cn(
            'shrink-0 text-xs font-medium tabular-nums',
            isStandardExpired(standard.nextCalibrationDate ?? null)
              ? STATUS_TONE.critical.text
              : STATUS_TONE.warning.text,
          )}
        >
          {due}
        </span>
      )}
    </li>
  )
}

export function VisitRow({ visit }: { visit: HomeVisit }) {
  const time = visit.scheduledAt
    ? formatInstant(visit.scheduledAt, 'time')
    : null
  const place = visit.address?.city ?? null
  const assetCount = visit.assetCount
  return (
    <li className={ROW_CLASS}>
      <Link
        to="/dashboard/visits/$id"
        params={{ id: String(visit.id) }}
        preload="intent"
        className={ROW_LINK_CLASS}
      >
        <RowText
          code={time}
          title={visit.customerName}
          meta={[
            plural(assetCount, {
              0: '0 instrumentos',
              one: '# instrumento',
              other: '# instrumentos',
            }),
            place,
            visit.technicianName,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
      </Link>
      <StatusBadge
        tone={VISIT_STATUS.tone(visit.status)}
        description={STATUS_HELP.visit[visit.status]}
      >
        {VISIT_STATUS.label(visit.status)}
      </StatusBadge>
    </li>
  )
}

export function BillingRow({
  item,
  readOnly,
}: {
  item: HomeBillingItem
  readOnly?: boolean
}) {
  const certificateCount = item.certificateRefs.length
  return (
    <li className={ROW_CLASS}>
      <div className="min-w-0 flex-1">
        <RowText
          code={item.serviceOrderNumber}
          title={item.customer.name}
          meta={[
            item.unit.name,
            plural(certificateCount, {
              0: '0 certificados',
              one: '# certificado',
              other: '# certificados',
            }),
          ].join(' · ')}
        />
      </div>
      <span className="shrink-0 text-sm font-medium tabular-nums">
        {formatMoney(item.amountCents, item.currency)}
      </span>
      {readOnly ? null : (
        <RowAction
          label={rowActionLabel('bill')}
          render={
            <NavAnchor href="/dashboard/finance/billing-readiness?status=READY" />
          }
        />
      )}
    </li>
  )
}
