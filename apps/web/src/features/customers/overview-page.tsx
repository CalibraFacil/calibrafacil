import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { formatInstant } from '@calibra-facil/shared/format'

import {
  customerAuditLogQueryOptions,
  useCustomerAssetsData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import { summarizeAssetDue } from '@/features/customers/due-model'
import { buildCustomerTimeline } from '@/features/customers/record-model'
import { formatDate } from '@/features/assets/detail-model'
import { AssetFamilyTile } from '@/features/assets/components/asset-family-tile'
import { assetDueLabel } from '@/features/assets/components/columns'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'
import { usePeekCan } from '@/components/list/peek-access'
import {
  cutTimelineAt,
  openWorkDisclosure,
  timelineCoverageCutoff,
} from '@/components/record/partial-pages'
import { RecordSection } from '@/components/record/record-section'
import {
  useCustomerOpenWork,
  type OpenCount,
} from '@/features/customers/open-work'
import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { Card } from '@calibra-facil/ui/card'
import { Timeline } from '@calibra-facil/ui/record-timeline'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { jobRouteId } from '@/lib/route-identifiers'
import { STATUS_HELP } from '@/lib/status-help'

/** Same hover and focus ring as the shared `StackedRow`. */
const ROW_LINK_CLASS =
  'flex items-center gap-3 px-3.5 py-2.5 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset'

/** The customer's asset rows carry the joined type as untyped extras. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/** One open record: its code (a link), what it is about, and its status. */
function WorkRow({
  code,
  detail,
  status,
}: {
  code: ReactNode
  detail?: ReactNode
  status: ReactNode
}) {
  return (
    <li className="flex min-w-0 items-center justify-between gap-3 py-3">
      <span className="min-w-0 text-sm">
        <span className="block truncate font-mono text-[0.8125rem] tabular-nums">
          {code}
        </span>
        {detail ? (
          <span className="block truncate text-muted-foreground text-xs">
            {detail}
          </span>
        ) : null}
      </span>
      {status}
    </li>
  )
}

/**
 * The way from a cut list of open work into the tab that lists it all. The
 * counts are the rail card's ("Trabalho em aberto"); here only what the list
 * leaves out, and, when no exact total is known, that it may be partial.
 */
function WorkLine({
  line,
  more,
  shown,
  total,
  customerRouteId,
  tab,
}: {
  line: string | null
  /** The list leaves records out (an exact total above what it shows). */
  more: boolean
  /** Rows the list shows and the exact total, so the rail's number reconciles. */
  shown: number
  total: number | undefined
  customerRouteId: string
  tab: 'calibrations' | 'orders'
}) {
  if (!line) return null
  const label =
    tab === 'calibrations'
      ? t`Ver todas as calibrações`
      : t`Ver todos os pedidos`
  const link =
    tab === 'calibrations' ? (
      <Link
        to="/dashboard/clients/$id/calibrations"
        params={{ id: customerRouteId }}
        className="text-link hover:underline"
      >
        {label}
      </Link>
    ) : (
      <Link
        to="/dashboard/clients/$id/orders"
        params={{ id: customerRouteId }}
        className="text-link hover:underline"
      >
        {label}
      </Link>
    )
  return (
    <li className="py-2.5 text-muted-foreground text-xs">
      {more && total !== undefined ? (
        // The rail card says "6 abertas": the list says how many it shows.
        <>
          {t`Mostrando ${shown} de ${total}`} · {link}
        </>
      ) : more ? (
        link
      ) : (
        <>
          {line} · {link}
        </>
      )}
    </li>
  )
}

/** The disclosure under a cut list of one source's open work. */
function disclosure(
  count: OpenCount,
  shown: number,
  noun: { one: string; many: string },
) {
  return openWorkDisclosure(
    {
      shown,
      onPage: count.listed,
      total: count.exact,
      partialPage: count.partialPage,
      pageSize: count.pageSize,
    },
    noun,
  )
}

/** The list leaves out records an exact total proves exist. */
function exceeds(count: OpenCount, shown: number) {
  return count.exact !== undefined && count.exact > shown
}

/**
 * The customer's overview tab (direction B): the instruments that need
 * attention, the open work (the items; the counts are the rail card's), and
 * the activity last. The qualification, billing and portal access are the
 * record's properties, in the rail.
 */
export function ClientOverviewTab({ id }: { id: string }) {
  const can = usePeekCan()
  const { data: customer, isLoading } = useCustomerDetailData(id)
  const customerId = customer?.id

  const { data: assetsData } = useCustomerAssetsData({
    customerId,
    page: 1,
    limit: 100,
    search: '',
  })
  const openWork = useCustomerOpenWork(customerId)
  // The audit log is for who manages the customer's portal (access.ts).
  const canReadAudit = can({ client: ['manage_portal'] })
  const audit = useQuery({
    ...customerAuditLogQueryOptions(id),
    enabled: canReadAudit,
  })

  if (isLoading) {
    return <OverviewSkeleton />
  }

  if (!customer) {
    return (
      <Alert variant="error">
        <AlertTitle>{t`Cliente não encontrado.`}</AlertTitle>
      </Alert>
    )
  }

  const assetItems = assetsData?.data ?? []
  const due = summarizeAssetDue(
    assetItems,
    new Date(),
    assetsData?.pagination?.total,
  )
  const attentionAssets = due.attention
    .slice(0, 5)
    .map((item) => assetItems.find((asset) => asset.id === item.id))
    .filter((asset) => asset !== undefined)

  const { recentJobs, recentOrders, recentRequests, work, counts } = openWork
  const workLoading = openWork.loading
  const auditRows = audit.data?.data ?? []
  const timeline = buildCustomerTimeline({
    auditLog: auditRows,
    jobs: recentJobs,
    serviceOrders: recentOrders,
    requests: recentRequests,
  })
  // Each source is its latest page (newest first by the date below). Older
  // than the oldest date every cut source still covers, one of them has
  // events the page did not bring: the activity stops there.
  const timelineCutoff = timelineCoverageCutoff([
    {
      dates: recentJobs.map((job) => job.createdAt),
      complete: !counts.jobs.partialPage,
    },
    {
      dates: recentOrders.map((order) => order.openedAt),
      complete: !counts.orders.partialPage,
    },
    {
      dates: recentRequests.map((request) => request.submittedAt),
      complete: !counts.requests.partialPage,
    },
    {
      dates: auditRows.map((row) => row.performedAt),
      complete: auditRows.length >= (audit.data?.pagination?.total ?? 0),
    },
  ])
  const cutoffDate =
    timelineCutoff === null
      ? ''
      : formatInstant(new Date(timelineCutoff).toISOString(), 'date')
  const shownJobs = work.jobs.slice(0, 3)
  const shownOrders = work.serviceOrders.slice(0, 3)
  const shownRequests = work.requests.slice(0, 3)
  // One home per fact: a record listed under "Em andamento" is not repeated
  // as an event in the activity below it.
  const listedIds = new Set([
    ...shownJobs.map((job) => `job-${job.id}`),
    ...shownOrders.map((order) => `so-${order.id}`),
    ...shownRequests.map((request) => `request-${request.id}`),
  ])
  const shownTimeline = cutTimelineAt(
    timeline,
    (event) => event.at,
    timelineCutoff,
  ).kept.filter((event) => !listedIds.has(event.id))
  const jobsLine = disclosure(counts.jobs, shownJobs.length, {
    one: t`calibração`,
    many: t`calibrações`,
  })
  const ordersLine = disclosure(counts.orders, shownOrders.length, {
    one: t`OS`,
    many: t`OS`,
  })
  const requestsLine = disclosure(counts.requests, shownRequests.length, {
    one: t`solicitação`,
    many: t`solicitações`,
  })
  const nothingListed =
    shownJobs.length + shownOrders.length + shownRequests.length === 0 &&
    !jobsLine &&
    !ordersLine &&
    !requestsLine

  return (
    <div className="flex min-w-0 flex-col gap-8">
      {attentionAssets.length > 0 ? (
        <RecordSection
          title={t`Instrumentos que precisam de atenção`}
          action={
            <Link
              to="/dashboard/clients/$id/assets"
              params={{ id }}
              className="text-link text-sm hover:underline"
            >
              {t`Ver todos`}
            </Link>
          }
        >
          <Card className="overflow-hidden py-0">
            <ul
              aria-label={t`Instrumentos que precisam de atenção`}
              className="divide-y"
            >
              {attentionAssets.map((asset) => {
                const dueLabel = assetDueLabel(asset)
                return (
                  <li key={asset.id}>
                    <Link
                      to="/dashboard/assets/$id"
                      params={{ id: assetRouteId(asset) }}
                      className={ROW_LINK_CLASS}
                    >
                      <AssetFamilyTile
                        slug={textOrNull(asset.assetTypeSlug)}
                        name={textOrNull(asset.assetTypeName)}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-sm">
                          {asset.name}
                        </span>
                        <span className="block font-mono text-muted-foreground text-xs">
                          {asset.tag}
                        </span>
                      </span>
                      {dueLabel ? (
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1.5 font-medium text-xs',
                            STATUS_TONE[dueLabel.tone].text,
                          )}
                        >
                          <span
                            aria-hidden
                            className={cn(
                              'size-1.5 rounded-full',
                              STATUS_TONE[dueLabel.tone].dot,
                            )}
                          />
                          {dueLabel.text}
                        </span>
                      ) : null}
                      <span className="hidden w-24 shrink-0 text-end text-muted-foreground text-xs tabular-nums sm:block">
                        {formatDate(asset.nextCalibrationDate)}
                      </span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </Card>
        </RecordSection>
      ) : null}

      <RecordSection title={t`Em aberto`}>
        {workLoading ? (
          <Skeleton className="h-24 w-full rounded-xl" />
        ) : nothingListed ? (
          <p className="text-muted-foreground text-sm">
            {t`Nenhuma calibração, OS ou solicitação em aberto.`}
          </p>
        ) : (
          <Card className="px-5 py-0.5">
            <ul aria-label={t`Trabalho em andamento`} className="divide-y">
              {shownJobs.map((job) => (
                <WorkRow
                  key={`job-${job.id}`}
                  code={
                    <Link
                      to="/dashboard/jobs/$id"
                      params={{ id: jobRouteId(job) }}
                      className="text-link hover:underline"
                    >
                      {job.jobId}
                    </Link>
                  }
                  detail={job.assetName}
                  status={<JobStatusBadge status={job.status} />}
                />
              ))}
              <WorkLine
                line={jobsLine}
                more={exceeds(counts.jobs, shownJobs.length)}
                shown={shownJobs.length}
                total={counts.jobs.exact}
                customerRouteId={id}
                tab="calibrations"
              />
              {shownOrders.map((order) => (
                <WorkRow
                  key={`so-${order.id}`}
                  code={
                    <Link
                      to="/dashboard/service-orders/$publicId"
                      params={{ publicId: order.publicId }}
                      className="text-link hover:underline"
                    >
                      {order.serviceOrderNumber}
                    </Link>
                  }
                  status={<ServiceOrderStatusBadge status={order.status} />}
                />
              ))}
              <WorkLine
                line={ordersLine}
                more={exceeds(counts.orders, shownOrders.length)}
                shown={shownOrders.length}
                total={counts.orders.exact}
                customerRouteId={id}
                tab="orders"
              />
              {shownRequests.map((request) => {
                const requestId = request.id
                return (
                  <WorkRow
                    key={`request-${request.id}`}
                    code={
                      <Link
                        to="/dashboard/requests/$id"
                        params={{ id: String(request.id) }}
                        className="font-sans text-link text-sm hover:underline"
                      >
                        {t`Solicitação nº ${requestId}`}
                      </Link>
                    }
                    status={
                      <StatusBadge
                        tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
                        description={
                          STATUS_HELP.calibrationRequest[request.status]
                        }
                      >
                        {CALIBRATION_REQUEST_STATUS.label(request.status)}
                      </StatusBadge>
                    }
                  />
                )
              })}
              <WorkLine
                line={requestsLine}
                more={exceeds(counts.requests, shownRequests.length)}
                shown={shownRequests.length}
                total={counts.requests.exact}
                customerRouteId={id}
                tab="orders"
              />
            </ul>
          </Card>
        )}
      </RecordSection>

      <RecordSection title={t`Atividade`}>
        {workLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-2/3" />
          </div>
        ) : (
          <Timeline
            label={t`Atividade do cliente`}
            events={shownTimeline}
            density="rows"
            empty={
              <p className="py-3 text-muted-foreground text-sm">
                {timelineCutoff === null
                  ? t`Nenhum evento registrado para este cliente.`
                  : t`Nenhum evento no período mostrado.`}
              </p>
            }
          />
        )}
        {timelineCutoff === null ? null : (
          <p className="text-muted-foreground text-xs">
            <Trans>
              Mostrando desde <span className="tabular-nums">{cutoffDate}</span>
              . Eventos anteriores: veja as abas{' '}
              <Link
                to="/dashboard/clients/$id/calibrations"
                params={{ id }}
                className="text-link hover:underline"
              >
                Calibrações
              </Link>{' '}
              e{' '}
              <Link
                to="/dashboard/clients/$id/orders"
                params={{ id }}
                className="text-link hover:underline"
              >
                Pedidos
              </Link>
              .
            </Trans>
          </p>
        )}
        {canReadAudit ? null : (
          <p className="text-muted-foreground text-xs">
            {t`As alterações do cadastro aparecem para quem gerencia o portal do cliente.`}
          </p>
        )}
      </RecordSection>
    </div>
  )
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-8">
      <Skeleton className="h-48 rounded-2xl" />
      <Skeleton className="h-40 rounded-2xl" />
    </div>
  )
}
