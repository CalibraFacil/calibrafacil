import { JobStatusBadge } from './job-status-badge'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { EllipsisIcon, EyeIcon, PlayIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Button } from '@calibra-facil/ui/button'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { Menu, MenuPopup, MenuItem, MenuTrigger } from '@calibra-facil/ui/menu'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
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
  if (status === 'DRAFT') return t`Iniciar execução`
  if (status === 'IN_PROGRESS' || status === 'REJECTED') {
    return t`Continuar execução`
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
      className="font-mono font-medium hover:underline"
      // The row is the list's tab stop (peek); the link stays for
      // Cmd/Ctrl-click and a new tab.
      tabIndex={-1}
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
  if (!job.dueDate) return <EmptyValue />
  return (
    <TwoLineCell
      primary={formatCalendarDate(job.dueDate, 'date')}
      secondary={
        signal ? (
          <span
            className={cn(
              signal.tone !== 'neutral' &&
                cn('font-medium', STATUS_TONE[signal.tone].text),
            )}
          >
            {signal.label}
          </span>
        ) : null
      }
    />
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
        'flex items-center gap-1.5',
        tone !== 'neutral' && tone !== 'ok' && STATUS_TONE[tone].text,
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
  const code = job.jobId
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={ROW_ACTIONS_TRIGGER_CLASS}
            aria-label={t`Ações de ${code}`}
          />
        }
      >
        <EllipsisIcon />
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
              <EyeIcon />
              <Trans>Abrir calibração</Trans>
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
                <PlayIcon />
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
    header: () => t`Calibração`,
    cell: ({ row }) => <JobDetailLink job={row.original} />,
  },
  {
    // The flexible column: it takes the width the others leave, so the name
    // (with its model) shows in full when there is room and truncates first.
    accessorKey: 'assetName',
    header: () => t`Instrumento e cliente`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className={FLEX_FILL}>
            <span className="flex min-w-0 items-baseline gap-1.5">
              <TruncatedText className="max-w-none font-medium">
                {row.original.assetName || t`Instrumento sem nome`}
              </TruncatedText>
              {row.original.assetTag ? (
                <span className="shrink-0 font-mono text-muted-foreground text-xs">
                  {row.original.assetTag}
                </span>
              ) : null}
            </span>
          </span>
        }
        secondary={
          <TruncatedText className={FLEX_FILL}>
            {row.original.customerName || t`Cliente não informado`}
          </TruncatedText>
        }
      />
    ),
  },
  {
    accessorKey: 'serviceName',
    header: () => t`Serviço`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => (
      <TwoLineCell
        truncate="sm"
        primary={row.original.serviceName || <EmptyValue />}
        secondary={
          row.original.methodName
            ? `${row.original.methodName} v${row.original.methodVersion}`
            : null
        }
      />
    ),
  },
  {
    accessorKey: 'technicianName',
    header: () => t`Técnico`,
    meta: { truncate: 'xs', ...columnFit({ showFrom: '2xl' }) },
    cell: ({ row }) => row.original.technicianName || <EmptyValue />,
  },
  {
    accessorKey: 'dueDate',
    header: () => t`Prazo`,
    cell: ({ row }) => <JobDueCell job={row.original} />,
  },
  {
    // Lifecycle and billing in one column. Below 1440 px the service, and
    // below 1536 px the technician, stay in the peek: the table fits 1024 and
    // 1280 px with the views panel open, no sideways scroll.
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className="flex items-center gap-1.5">
            <JobStatusBadge status={row.original.status} />
            <SyncStateBadge syncState={row.original.syncState} />
          </span>
        }
        secondary={<JobBillingLine job={row.original} />}
      />
    ),
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row }) => <JobRowActions job={row.original} />,
  },
]
