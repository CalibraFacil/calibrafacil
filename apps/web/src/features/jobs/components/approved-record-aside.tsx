import { HugeiconsIcon } from '@hugeicons/react'
import {
  FileDownloadIcon,
  Edit02Icon,
  Alert02Icon,
} from '@hugeicons/core-free-icons'
import { Button } from '@calibra-facil/ui/button'
import {
  AuditTimeline,
  buildJobTimelineEvents,
} from '@/components/audit-timeline'
import { Spinner } from '@calibra-facil/ui/spinner'
import {
  formatDateTime,
  type ApprovedJobRecordData,
} from '@/features/jobs/detail-model'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import {
  CalibrationLabelIcon,
  OutOfToleranceIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PrintLabelButton } from '@/features/printing/print-label-button'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import { useOperationAvailability } from '@/runtime/use-operation-availability'

type Availability = ReturnType<typeof useOperationAvailability>

export function ApprovedRecordAside({
  job,
  certificatePreviewUrl,
  isGeneratingLabel,
  isDownloadingLabel,
  labelPending,
  amendAvailability,
  canAmend,
  canWithdraw,
  withdrawAvailability,
  flagOutOfToleranceAvailability,
  canFlagOutOfTolerance,
  handleDownloadCertificate,
  handleDownloadLabel,
  handleGenerateLabel,
  setIsAmendDialogOpen,
  setIsWithdrawDialogOpen,
  setIsOotDialogOpen,
}: {
  job: ApprovedJobRecordData
  certificatePreviewUrl: string | null | undefined
  isGeneratingLabel: boolean
  isDownloadingLabel: boolean
  labelPending: boolean
  amendAvailability: Availability
  canAmend: boolean
  canWithdraw: boolean
  withdrawAvailability: Availability
  flagOutOfToleranceAvailability: Availability
  canFlagOutOfTolerance: boolean
  handleDownloadCertificate: () => void
  handleDownloadLabel: () => void
  handleGenerateLabel: () => void
  setIsAmendDialogOpen: (open: boolean) => void
  setIsWithdrawDialogOpen: (open: boolean) => void
  setIsOotDialogOpen: (open: boolean) => void
}) {
  return (
    <aside className="flex min-w-0 flex-col gap-6">
      <DetailsSection title="Certificado">
        <div className="flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-xs/5 not-dark:bg-clip-padding">
          {job.certificateUrl ? (
            <div className="space-y-3">
              <div
                role="button"
                tabIndex={0}
                aria-label="Abrir certificado em nova aba"
                className="aspect-[3/4] cursor-pointer overflow-hidden rounded-lg border bg-muted outline-none transition-opacity hover:opacity-95 focus-visible:ring-2 focus-visible:ring-ring"
                onClick={handleDownloadCertificate}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault()
                    void handleDownloadCertificate()
                  }
                }}
              >
                {/* No `sandbox` on purpose: Chromium refuses to instantiate its
                        PDF viewer inside any sandboxed frame (plugins are disabled
                        regardless of the token list), which would blank the preview.
                        The src is our own signed certificate URL. */}
                {/* oxlint-disable-next-line react/iframe-missing-sandbox */}
                <iframe
                  src={`${certificatePreviewUrl ?? job.certificateUrl}#toolbar=0&navpanes=0`}
                  className="w-full h-full border-0 pointer-events-none"
                  title="Certificate Preview"
                />
              </div>
              <p className="text-center text-xs text-muted-foreground">
                Clique para abrir em nova aba
              </p>
            </div>
          ) : job.status === 'GENERATING_PDF' ? (
            <div className="flex aspect-[3/4] flex-col items-center justify-center gap-3 rounded-lg bg-muted/50">
              <Spinner className="h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Gerando certificado...
              </p>
            </div>
          ) : (
            <div className="flex aspect-[3/4] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted bg-muted/50">
              <HugeiconsIcon
                icon={FileDownloadIcon}
                className="h-8 w-8 text-muted-foreground"
              />
              <p className="text-sm text-muted-foreground text-center">
                Certificado não disponível
              </p>
            </div>
          )}
          <div className="grid gap-2">
            <Button
              variant="outline"
              className="w-full justify-start"
              onClick={job.labelUrl ? handleDownloadLabel : handleGenerateLabel}
              disabled={isGeneratingLabel || isDownloadingLabel || labelPending}
            >
              {isGeneratingLabel || isDownloadingLabel || labelPending ? (
                <Spinner />
              ) : (
                <HugeiconsIcon icon={CalibrationLabelIcon} />
              )}
              {labelPending
                ? 'Gerando etiqueta…'
                : job.labelUrl
                  ? 'Baixar etiqueta QR'
                  : 'Gerar etiqueta QR'}
            </Button>
            <PrintLabelButton jobId={job.id} className="w-full justify-start" />
            {canAmend && (
              <ActionAvailabilityGate
                availability={amendAvailability}
                className="w-full"
              >
                {({ disabled }) => (
                  <Button
                    variant="ghost"
                    disabled={disabled}
                    className="w-full justify-start"
                    onClick={() => setIsAmendDialogOpen(true)}
                  >
                    <HugeiconsIcon icon={Edit02Icon} />
                    Retificar certificado
                  </Button>
                )}
              </ActionAvailabilityGate>
            )}
            {canWithdraw && (
              <ActionAvailabilityGate
                availability={withdrawAvailability}
                className="w-full"
              >
                {({ disabled }) => (
                  <Button
                    variant="ghost"
                    disabled={disabled}
                    className="w-full justify-start text-destructive-foreground hover:bg-destructive/8"
                    onClick={() => setIsWithdrawDialogOpen(true)}
                  >
                    <HugeiconsIcon icon={Alert02Icon} />
                    Retirar certificado
                  </Button>
                )}
              </ActionAvailabilityGate>
            )}
            {canFlagOutOfTolerance && (
              <ActionAvailabilityGate
                availability={flagOutOfToleranceAvailability}
                className="w-full"
              >
                {({ disabled }) => (
                  <Button
                    variant="outline"
                    disabled={disabled}
                    className="w-full justify-start"
                    onClick={() => setIsOotDialogOpen(true)}
                  >
                    <HugeiconsIcon icon={OutOfToleranceIcon} />
                    Registrar NC 7.10
                  </Button>
                )}
              </ActionAvailabilityGate>
            )}
          </div>
        </div>
      </DetailsSection>

      <DetailsSection title="Responsáveis">
        <DetailsList>
          <DetailsItem label="Técnico executor">
            {job.technicianName}
          </DetailsItem>
          <DetailsItem label="Aprovador">
            {job.approverName || 'Sistema'}
          </DetailsItem>
          <DetailsItem label="Aprovado em" mono>
            {formatDateTime(job.approvedAt)}
          </DetailsItem>
        </DetailsList>
      </DetailsSection>

      <DetailsSection title="Histórico">
        <div className="rounded-xl border bg-card p-4 shadow-xs/5 not-dark:bg-clip-padding">
          <AuditTimeline
            events={buildJobTimelineEvents(job)}
            showCard={false}
          />
        </div>
      </DetailsSection>
    </aside>
  )
}
