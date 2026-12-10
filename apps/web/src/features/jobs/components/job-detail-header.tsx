import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { cn } from '@calibra-facil/ui/utils'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Calendar03Icon,
  Cancel01Icon,
  MultiplicationSignIcon,
  PlayIcon,
  RefreshIcon,
  UserAdd01Icon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import type { useOperationAvailability } from '@/runtime/use-operation-availability'
import { CertificateProgressButton } from './certificate-progress-button'
import { JobStatusBadge } from './job-status-badge'
import { jobDueSignal } from '../due-signal'
import type { JobDetailData } from '../job-detail-types'
import type { JobStatus } from '../detail-model'

type Availability = ReturnType<typeof useOperationAvailability>

/** The meta row of a job: customer · instrument · due date · technician. */
export function jobHeaderMeta(job: {
  status: JobStatus
  customerName?: string | null
  assetName?: string | null
  assetTag?: string | null
  dueDate?: string | null
  isOverdue?: boolean | null
  daysUntilDue?: number | null
  technicianName?: string | null
}): PageMetaItem[] {
  const meta: PageMetaItem[] = []
  if (job.customerName) {
    meta.push({ id: 'customer', icon: UserIcon, label: job.customerName })
  }
  if (job.assetName) {
    meta.push({
      id: 'asset',
      icon: MeasuringInstrumentIcon,
      label: job.assetTag ? (
        <span>
          {job.assetName}{' '}
          <span className="font-mono text-xs">{job.assetTag}</span>
        </span>
      ) : (
        job.assetName
      ),
    })
  }
  if (job.dueDate) {
    meta.push({
      id: 'due',
      icon: Calendar03Icon,
      label: `Prazo ${formatCalendarDate(job.dueDate, 'date')}`,
    })
    const signal = jobDueSignal(job)
    if (signal && signal.tone !== 'neutral') {
      meta.push({ id: 'due-signal', label: signal.label, tone: signal.tone })
    }
  }
  meta.push(
    job.technicianName
      ? { id: 'technician', label: `Técnico: ${job.technicianName}` }
      : { id: 'technician', label: 'Sem técnico', tone: 'warning' },
  )
  return meta
}

/**
 * The job's page header. The lifecycle decides which commands exist (review:
 * approve/reject; render failure: re-issue/reject; open: execute), the
 * server's `allowedActions` decides whether this member may run them, and the
 * availability gate whether they can run right now (connectivity, outbox).
 */
export function JobDetailHeader({
  job,
  id,
  isGeneratingPdf,
  inReview,
  canApprove,
  canReject,
  canExecute,
  canAssign,
  canCancel,
  renderFailure,
  approveAvailability,
  rejectAvailability,
  assignAvailability,
  onOpenApprove,
  onOpenReject,
  onOpenAssign,
  onOpenCancel,
}: {
  job: JobDetailData
  id: string
  isGeneratingPdf: boolean
  inReview: boolean
  canApprove: boolean
  canReject: boolean
  canExecute: boolean
  canAssign: boolean
  canCancel: boolean
  renderFailure: {
    canRetry: boolean
    retrying: boolean
    availability: Availability
    onRetry: () => void
  } | null
  approveAvailability: Availability
  rejectAvailability: Availability
  assignAvailability: Availability
  onOpenApprove: () => void
  onOpenReject: () => void
  onOpenAssign: () => void
  onOpenCancel: () => void
}) {
  const status: JobStatus = job.status

  const rejectButton = canReject ? (
    <ActionAvailabilityGate availability={rejectAvailability}>
      {({ disabled }) => (
        <Button
          variant="destructive-outline"
          disabled={disabled}
          onClick={() => onOpenReject()}
        >
          <HugeiconsIcon icon={MultiplicationSignIcon} />
          Rejeitar
        </Button>
      )}
    </ActionAvailabilityGate>
  ) : null

  const assignButton = canAssign ? (
    <ActionAvailabilityGate availability={assignAvailability}>
      {({ disabled }) => (
        <Button
          variant="outline"
          disabled={disabled}
          onClick={() => onOpenAssign()}
        >
          <HugeiconsIcon icon={UserAdd01Icon} />
          {job.technicianName ? 'Trocar técnico' : 'Atribuir técnico'}
        </Button>
      )}
    </ActionAvailabilityGate>
  ) : null

  // The lifecycle's main command, then the secondary ones beside it.
  let main: ReactNode = null
  let secondary: ReactNode[] = []
  if (isGeneratingPdf) {
    main = <CertificateProgressButton status="running" />
  } else if (renderFailure) {
    main = renderFailure.canRetry ? (
      <ActionAvailabilityGate availability={renderFailure.availability}>
        {({ disabled }) => (
          <Button
            disabled={disabled || renderFailure.retrying}
            loading={renderFailure.retrying}
            onClick={() => renderFailure.onRetry()}
          >
            <HugeiconsIcon icon={RefreshIcon} />
            Reemitir certificado
          </Button>
        )}
      </ActionAvailabilityGate>
    ) : null
    secondary = [rejectButton]
  } else if (inReview) {
    main = canApprove ? (
      <ActionAvailabilityGate availability={approveAvailability}>
        {({ disabled }) => (
          <CertificateProgressButton
            status="idle"
            disabled={disabled}
            onApprove={() => onOpenApprove()}
            className="max-sm:w-full!"
          />
        )}
      </ActionAvailabilityGate>
    ) : null
    secondary = [assignButton, rejectButton]
  } else if (canExecute) {
    main = (
      <Button
        render={<Link to="/dashboard/jobs/$id/execute" params={{ id }} />}
      >
        <HugeiconsIcon icon={PlayIcon} />
        {status === 'DRAFT' ? 'Iniciar execução' : 'Continuar execução'}
      </Button>
    )
    secondary = [assignButton]
  } else {
    secondary = [assignButton]
  }
  const secondaryActions = secondary.filter(Boolean)
  const hasActions = Boolean(main) || secondaryActions.length > 0
  // A phone stacks the main command full width on top, the rest in a grid.
  const slotClass =
    '*:w-full sm:*:w-auto [&_button]:w-full sm:[&_button]:w-auto'

  return (
    <PageHeader
      back={{ label: 'Calibrações', render: <Link to="/dashboard/jobs" /> }}
      title={<span className="font-mono tracking-tight">{job.jobId}</span>}
      titleAdornment={
        <span className="flex flex-wrap items-center gap-1.5">
          {/* While the PDF renders the progress control says so; the badge
              would only repeat it. */}
          {isGeneratingPdf ? null : <JobStatusBadge status={status} />}
          {job.supersedesId ? (
            <Badge variant="outline">
              Retificação v{job.amendmentNumber || 1}
            </Badge>
          ) : null}
        </span>
      }
      meta={jobHeaderMeta(job)}
      menuActions={
        canCancel
          ? [
              {
                id: 'cancel',
                label: 'Cancelar calibração',
                icon: Cancel01Icon,
                destructive: true,
                // Not disabled when it cannot run right now: a menu item has
                // no tooltip, so the dialog it opens says why (and offers the
                // sync that clears it) and holds the command.
                onClick: onOpenCancel,
              },
            ]
          : undefined
      }
      primaryAction={
        hasActions ? (
          <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center sm:justify-end">
            {secondaryActions.map((action, index) => (
              <div
                key={index}
                className={cn(
                  slotClass,
                  secondaryActions.length === 1 && 'max-sm:col-span-2',
                )}
              >
                {action}
              </div>
            ))}
            {main ? (
              <div
                className={cn(
                  slotClass,
                  'max-sm:order-first max-sm:col-span-2',
                )}
              >
                {main}
              </div>
            ) : null}
          </div>
        ) : undefined
      }
    />
  )
}
