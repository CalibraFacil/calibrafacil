import { JobStatusBadge } from './job-status-badge'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  MoreHorizontalIcon,
  PlayIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { Menu, MenuPopup, MenuItem, MenuTrigger } from '@calibra-facil/ui/menu'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { FINANCIAL_STATUS } from '@calibra-facil/shared'
import { jobRouteId } from '@/lib/route-identifiers'
import { usePathPrewarmIntent } from '@/lib/use-route-prewarm-intent'
import type { Job } from '@/features/jobs/types'
import { jobDueSignal } from '@/features/jobs/due-signal'
import { formatCalendarDate } from '@calibra-facil/shared/format'

function jobDetailPath(job: Job) {
  return `/dashboard/jobs/${encodeURIComponent(jobRouteId(job))}`
}

function jobExecutePath(job: Job) {
  return `${jobDetailPath(job)}/execute`
}

/** The execution entry a row offers, by status (none once it left the bench). */
export function jobExecutionEntry(status: Job['status']) {
  if (status === 'DRAFT') return 'Iniciar execução'
  if (status === 'IN_PROGRESS' || status === 'REJECTED') {
    return 'Continuar execução'
  }
  return null
}

function JobDetailLink({ job }: { job: Job }) {
  const routeId = jobRouteId(job)
  const prewarmIntentHandlers = usePathPrewarmIntent(jobDetailPath(job))

  return (
    <Link
      to="/dashboard/jobs/$id"
      params={{ id: routeId }}
      className="whitespace-nowrap font-mono font-medium text-[0.8125rem] tabular-nums hover:underline"
      preload="intent"
      {...prewarmIntentHandlers}
    >
      {job.jobId}
    </Link>
  )
}

function JobDropdownLink({
  job,
  to,
  linkProps,
  className,
  children,
}: {
  job: Job
  to: '/dashboard/jobs/$id' | '/dashboard/jobs/$id/execute'
  linkProps?: ComponentPropsWithoutRef<'a'>
  className?: string
  children: ReactNode
}) {
  const routeId = jobRouteId(job)
  const prewarmIntentHandlers = usePathPrewarmIntent(
    to.endsWith('/execute') ? jobExecutePath(job) : jobDetailPath(job),
  )

  return (
    <Link
      {...linkProps}
      to={to}
      params={{ id: routeId }}
      className={className}
      preload="intent"
      {...prewarmIntentHandlers}
    >
      {children}
    </Link>
  )
}

/** The due date and, while the job is open, how close it is. */
export function JobDueCell({ job }: { job: Job }) {
  const signal = jobDueSignal(job)
  if (!job.dueDate) {
    return <span className="text-muted-foreground">Sem prazo</span>
  }
  return (
    <div className="flex flex-col whitespace-nowrap">
      <span className="tabular-nums">
        {formatCalendarDate(job.dueDate, 'date')}
      </span>
      {signal ? (
        <span
          className={cn(
            'text-xs',
            signal.tone === 'neutral'
              ? 'text-muted-foreground'
              : cn('font-medium', STATUS_TONE[signal.tone].text),
          )}
        >
          {signal.label}
        </span>
      ) : null}
    </div>
  )
}

/**
 * Billing under the job status: quiet text (it is secondary to the
 * lifecycle), toned only when billing needs someone.
 */
function JobBillingLine({ job }: { job: Job }) {
  const status = job.financialStatus ?? 'UNBILLED'
  const tone = FINANCIAL_STATUS.tone(status)
  return (
    <span
      className={cn(
        'flex items-center gap-1.5 whitespace-nowrap text-xs',
        tone === 'neutral' || tone === 'ok'
          ? 'text-muted-foreground'
          : STATUS_TONE[tone].text,
      )}
    >
      {FINANCIAL_STATUS.label(status)}
      {job.invoiceDocumentNumber ? (
        <span className="font-mono">{job.invoiceDocumentNumber}</span>
      ) : null}
    </span>
  )
}

/** The row menu: open the record, or go straight to the bench. */
export function JobRowActions({ job }: { job: Job }) {
  const executionEntry = jobExecutionEntry(job.status)
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Ações de ${job.jobId}`}
          />
        }
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem
          render={(props) => (
            <JobDropdownLink
              to="/dashboard/jobs/$id"
              job={job}
              linkProps={props}
              className={props.className}
            >
              <HugeiconsIcon icon={ViewIcon} />
              Abrir calibração
            </JobDropdownLink>
          )}
        />
        {executionEntry ? (
          <MenuItem
            render={(props) => (
              <JobDropdownLink
                to="/dashboard/jobs/$id/execute"
                job={job}
                linkProps={props}
                className={props.className}
              >
                <HugeiconsIcon icon={PlayIcon} />
                {executionEntry}
              </JobDropdownLink>
            )}
          />
        ) : null}
      </MenuPopup>
    </Menu>
  )
}

export const jobsColumns: ColumnDef<Job>[] = [
  {
    accessorKey: 'jobId',
    header: 'Calibração',
    cell: ({ row }) => <JobDetailLink job={row.original} />,
  },
  {
    accessorKey: 'assetName',
    header: 'Instrumento e cliente',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-52 flex-col xl:max-w-60">
        <span className="flex min-w-0 items-baseline gap-1.5">
          <span className="truncate font-medium">
            {row.original.assetName || 'Instrumento sem nome'}
          </span>
          {row.original.assetTag ? (
            <span className="shrink-0 font-mono text-muted-foreground text-xs">
              {row.original.assetTag}
            </span>
          ) : null}
        </span>
        <span className="truncate text-muted-foreground text-xs">
          {row.original.customerName || 'Cliente não informado'}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'serviceName',
    header: 'Serviço',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-40 flex-col xl:max-w-48">
        <span
          className="truncate"
          title={row.original.serviceName ?? undefined}
        >
          {row.original.serviceName || '—'}
        </span>
        {row.original.methodName ? (
          <span
            className="truncate text-muted-foreground text-xs"
            title={`${row.original.methodName} v${row.original.methodVersion}`}
          >
            {row.original.methodName} v{row.original.methodVersion}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'technicianName',
    header: 'Técnico',
    cell: ({ row }) =>
      row.original.technicianName ? (
        <span
          className="block max-w-28 truncate"
          title={row.original.technicianName}
        >
          {row.original.technicianName}
        </span>
      ) : (
        <span className="whitespace-nowrap text-muted-foreground">
          Sem técnico
        </span>
      ),
  },
  {
    accessorKey: 'dueDate',
    header: 'Prazo',
    cell: ({ row }) => <JobDueCell job={row.original} />,
  },
  {
    // Lifecycle and billing in one column: the table fits a 1440px screen
    // with the row menu in view, no sideways scroll.
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <div className="flex flex-col items-start gap-1">
        <span className="flex flex-wrap items-center gap-1.5">
          <JobStatusBadge status={row.original.status} />
          <SyncStateBadge syncState={row.original.syncState} />
        </span>
        <JobBillingLine job={row.original} />
      </div>
    ),
  },
  {
    id: 'actions',
    cell: ({ row }) => (
      <div className="flex justify-end">
        <JobRowActions job={row.original} />
      </div>
    ),
  },
]
