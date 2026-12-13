import { Link } from '@tanstack/react-router'
import { useRef } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { FileDownIcon } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'

import { CertificatePreview } from '@/features/jobs/components/certificate-preview'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import {
  useJobCertificateDownloadUrlData,
  useJobDetailData,
} from '@/features/jobs/queries'
import { apiRouteParam } from '@/lib/route-identifiers'

import { DECISION_RECEIPT_ID, jobPageId } from '../review-model'
import type { ReviewDecision } from './calibration-decision'

/** "CAL-2026-0117 aprovada.": what the decision did, for the announcer. */
export function outcomeSentence(
  code: string,
  outcome: ReviewDecision['outcome'],
): string {
  switch (outcome) {
    case 'approved':
      return t`${code} aprovada.`
    case 'returned':
      return t`${code} devolvida ao técnico.`
    case 'retried':
      return t`${code} enviada para emitir de novo.`
  }
}

/** The receipt's title: the code in mono, then what the decision did. */
function OutcomeTitle({
  code,
  outcome,
}: {
  code: string
  outcome: ReviewDecision['outcome']
}) {
  switch (outcome) {
    case 'approved':
      return (
        <Trans>
          <span className="font-mono tabular-nums">{code}</span> aprovada
        </Trans>
      )
    case 'returned':
      return (
        <Trans>
          <span className="font-mono tabular-nums">{code}</span> devolvida ao
          técnico
        </Trans>
      )
    case 'retried':
      return (
        <Trans>
          <span className="font-mono tabular-nums">{code}</span> enviada para
          emitir de novo
        </Trans>
      )
  }
}

/**
 * The last decision, as the server has it now (spec §3.4 "after a decision"):
 * the status the command answered, then the job's own status, re-read every
 * 2 s while the certificate renders (`GENERATING_PDF`). It never claims a
 * certificate exists before the server says APPROVED; a failed render shows
 * as such. No percentage: the API reports none, so the wait shows as a spinner,
 * with the reassurance that nobody has to wait for it. Once APPROVED and the
 * record names its PDF, the receipt is "Certificado pronto": page 1 as a
 * thumbnail and "Baixar PDF". The next item of the queue is already open.
 *
 * It takes the focus when it appears: the decision's dialog and panel are gone
 * with the decided item, so the keyboard lands here (then Tab reaches "Abrir
 * calibração", "Fechar aviso" and the queue) instead of on the page body.
 */
export function DecisionReceipt({
  decision,
  onDismiss,
}: {
  decision: ReviewDecision
  onDismiss: () => void
}) {
  const pageId = jobPageId(decision.code)
  const ref = useRef<HTMLDivElement>(null)
  useMountEffect(() => {
    ref.current?.focus({ preventScroll: true })
    // The closing dialog may hand focus back to its (now removed) trigger
    // after this runs; take it back if it fell to the body.
    const frame = window.requestAnimationFrame(() => {
      const active = document.activeElement
      if (!active || active === document.body) {
        ref.current?.focus({ preventScroll: true })
      }
    })
    return () => window.cancelAnimationFrame(frame)
  })
  const { data: job } = useJobDetailData({
    id: pageId,
    apiJobId: apiRouteParam(pageId),
    refetchWhileGeneratingPdf: true,
  })
  // A decided job never returns to REVIEW on its own: a REVIEW read is a
  // cache that has not caught up yet (the desktop reads local-first), so the
  // command's answer stands until the record says something newer.
  const status = job && job.status !== 'REVIEW' ? job.status : decision.status
  const rendering = status === 'GENERATING_PDF'
  const issued = status === 'APPROVED'
  const failed = status === 'RENDER_FAILED'
  // Only a server-confirmed issue with a stored PDF shows the certificate.
  const certificateUrl = issued ? (job?.certificateUrl ?? null) : null
  const { data: signedUrl, isError: linkFailed } =
    useJobCertificateDownloadUrlData({
      certificateUrl,
      enabled: Boolean(certificateUrl && job),
      jobId: job?.id ?? pageId,
    })
  // No link, no preview: the record page keeps the full fallback.
  const showPdf = Boolean(certificateUrl && job && !linkFailed)
  const openPdf = () => {
    if (signedUrl) window.open(signedUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <Alert
      ref={ref}
      id={DECISION_RECEIPT_ID}
      tabIndex={-1}
      role="region"
      aria-label={t`Última decisão`}
      variant={failed ? 'error' : issued ? 'success' : 'info'}
      className="rounded-none border-x-0 border-t-0 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <AlertTitle className="flex flex-wrap items-center gap-2">
        <span>
          <OutcomeTitle code={decision.code} outcome={decision.outcome} />
        </span>
        <JobStatusBadge status={status} />
      </AlertTitle>
      {/* Later status changes (the certificate issued, or the render failed)
          are announced; the decision itself is announced by the page. */}
      <AlertDescription
        className="flex flex-row items-start gap-3"
        aria-live="polite"
      >
        {showPdf && certificateUrl && job ? (
          <div className="w-14 shrink-0">
            <CertificatePreview
              job={{ id: job.id, jobId: job.jobId, certificateUrl }}
              handleDownloadCertificate={openPdf}
              hint={null}
            />
          </div>
        ) : null}
        <div className="flex min-w-0 flex-col gap-2">
          {rendering ? (
            <>
              <span className="flex items-center gap-2">
                <Spinner aria-label={t`Emitindo o certificado`} />
                <Trans>
                  Aprovação registrada. O certificado está sendo gerado e
                  assinado; este aviso muda quando o servidor confirmar.
                </Trans>
              </span>
              <span className="text-muted-foreground">
                <Trans>
                  Você pode seguir para a próxima ou sair: o certificado fica na
                  calibração assim que ficar pronto.
                </Trans>
              </span>
            </>
          ) : issued ? (
            <span>
              {certificateUrl
                ? t`Certificado pronto: emitido e assinado.`
                : t`Certificado emitido e assinado.`}
            </span>
          ) : failed ? (
            <span>
              <Trans>
                A emissão falhou. A calibração aparece no grupo “Falha na
                emissão”.
              </Trans>
            </span>
          ) : decision.outcome === 'returned' ? (
            <span>
              <Trans>O motivo ficou no histórico da calibração.</Trans>
            </span>
          ) : null}
          <span className="flex flex-wrap gap-2">
            {showPdf ? (
              <Button
                size="xs"
                variant="outline"
                disabled={!signedUrl}
                render={
                  signedUrl ? (
                    <a href={signedUrl} target="_blank" rel="noreferrer" />
                  ) : undefined
                }
              >
                <FileDownIcon aria-hidden />
                <Trans>Baixar PDF</Trans>
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="outline"
              render={<Link to="/dashboard/jobs/$id" params={{ id: pageId }} />}
            >
              <Trans>Abrir calibração</Trans>
            </Button>
            <Button size="xs" variant="ghost" onClick={onDismiss}>
              <Trans>Fechar aviso</Trans>
            </Button>
          </span>
        </div>
      </AlertDescription>
    </Alert>
  )
}
