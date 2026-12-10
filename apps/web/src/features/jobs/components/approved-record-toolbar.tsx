import { Link } from '@tanstack/react-router'
import {
  Alert02Icon,
  FileDownloadIcon,
  Edit02Icon,
  PrinterIcon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import {
  PageHeader,
  type PageAction,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  CERTIFICATE_LIFECYCLE_STATUS,
  type CertificateLifecycleStatus,
} from '@calibra-facil/schemas'
import { CheckmarkCircle02Icon } from '@hugeicons/core-free-icons'
import { type ApprovedJobRecordData } from '@/features/jobs/detail-model'

/**
 * The approved record's header: the certificate's lifecycle next to the
 * number, who/what/when underneath, and the rare record actions (label,
 * amendment, withdrawal) in the "…" menu. The aside keeps the same actions
 * as buttons next to the certificate preview.
 */
export function ApprovedRecordToolbar({
  job,
  isSuperseded,
  isWithdrawn,
  isOutOfToleranceAsFound,
  labelPending,
  isGeneratingLabel,
  isDownloadingLabel,
  canAmend,
  canWithdraw,
  handleDownloadLabel,
  handleGenerateLabel,
  setIsAmendDialogOpen,
  setIsWithdrawDialogOpen,
  isDownloading,
  onDownloadCertificate,
}: {
  job: ApprovedJobRecordData
  isSuperseded: boolean
  isWithdrawn: boolean
  isOutOfToleranceAsFound: boolean
  labelPending: boolean
  isGeneratingLabel: boolean
  isDownloadingLabel: boolean
  canAmend: boolean
  canWithdraw: boolean
  handleDownloadLabel: () => void
  handleGenerateLabel: () => void
  setIsAmendDialogOpen: (open: boolean) => void
  setIsWithdrawDialogOpen: (open: boolean) => void
  isDownloading: boolean
  onDownloadCertificate: () => void
}) {
  const lifecycle: CertificateLifecycleStatus = isWithdrawn
    ? 'WITHDRAWN'
    : isSuperseded
      ? 'SUPERSEDED'
      : 'ISSUED'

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
  if (job.technicianName) {
    meta.push({ id: 'technician', label: `Técnico: ${job.technicianName}` })
  }

  const menuActions: PageAction[] = [
    {
      id: 'label',
      icon: PrinterIcon,
      label: labelPending
        ? 'Gerando etiqueta…'
        : job.labelUrl
          ? 'Baixar etiqueta QR'
          : 'Gerar etiqueta QR',
      disabled: isGeneratingLabel || isDownloadingLabel || labelPending,
      onClick: job.labelUrl ? handleDownloadLabel : handleGenerateLabel,
    },
  ]
  if (canAmend) {
    menuActions.push({
      id: 'amend',
      icon: Edit02Icon,
      label: 'Retificar certificado',
      // Not disabled when it cannot run right now: a menu item has no
      // tooltip, so the dialog it opens says why (and offers the sync that
      // clears it) and holds the command. Same for the withdrawal.
      onClick: () => setIsAmendDialogOpen(true),
    })
  }
  if (canWithdraw) {
    menuActions.push({
      id: 'withdraw',
      icon: Alert02Icon,
      label: 'Retirar certificado',
      destructive: true,
      onClick: () => setIsWithdrawDialogOpen(true),
    })
  }

  return (
    <PageHeader
      back={{ label: 'Calibrações', render: <Link to="/dashboard/jobs" /> }}
      title={<span className="font-mono tracking-tight">{job.jobId}</span>}
      titleAdornment={
        <span className="flex flex-wrap items-center gap-1.5">
          <StatusBadge tone={CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle)}>
            {CERTIFICATE_LIFECYCLE_STATUS.label(lifecycle)}
          </StatusBadge>
          {isOutOfToleranceAsFound ? (
            <Badge variant="error">Fora de tolerância (como encontrado)</Badge>
          ) : null}
          {job.supersedesId ? (
            <Badge variant="outline">
              <HugeiconsIcon icon={CheckmarkCircle02Icon} />
              Retificação v{job.amendmentNumber || 1}
            </Badge>
          ) : null}
        </span>
      }
      description={
        job.methodSnapshot.methodName
          ? `${job.serviceName ?? 'Calibração'} · ${job.methodSnapshot.methodName} v${job.methodSnapshot.methodVersion}`
          : (job.serviceName ?? undefined)
      }
      meta={meta}
      menuActions={menuActions}
      primaryAction={
        <Button
          // A superseded or withdrawn certificate is evidence, no longer the
          // document to hand out: not the page's blue call to action.
          variant={lifecycle === 'ISSUED' ? 'default' : 'outline'}
          className="max-sm:flex-1"
          onClick={() => onDownloadCertificate()}
          disabled={!job.certificateUrl || isDownloading}
          loading={isDownloading}
        >
          <HugeiconsIcon icon={FileDownloadIcon} />
          Baixar certificado
        </Button>
      }
    />
  )
}
