import { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { formatInstant } from '@calibra-facil/shared/format'
import { type ApprovedJobRecordData } from '@/features/jobs/detail-model'

/**
 * Certificate lifecycle banner - ISO 17025 Clause 7.8.8 (amendments) and 7.10
 * (nonconforming work). Says which of the four situations the record is in:
 * withdrawn, superseded by an issued amendment, valid with an amendment in
 * progress, or itself an amendment.
 */
export function ApprovedRecordAmendmentBanner({
  job,
}: {
  job: ApprovedJobRecordData
}) {
  const lifecycle = job.certificateLifecycle
  const withdrawn = lifecycle?.status === 'WITHDRAWN'
  const superseded = Boolean(job.supersededById)
  const inProgress = job.amendmentInProgress
  const tone: SignalTone = withdrawn || superseded ? 'critical' : 'warning'
  const title = withdrawn
    ? t`Certificado Retirado`
    : superseded
      ? t`Certificado Substituído`
      : inProgress
        ? t`Retificação em andamento`
        : t`Certificado Retificado`
  const withdrawnOn = lifecycle?.changedAt
    ? formatInstant(lifecycle.changedAt, 'date')
    : null
  const amendmentCode = inProgress?.jobId
  const version = job.amendmentNumber || 1

  return (
    <div
      role="status"
      className={`space-y-2 rounded-xl border p-4 ${STATUS_TONE[tone].alert}`}
    >
      <p className="flex items-center gap-2 text-base font-semibold">
        <TriangleAlertIcon className="h-5 w-5" />
        {title}
      </p>
      {withdrawn && (
        <>
          <p className="text-sm">
            {withdrawnOn ? (
              <Trans>
                Este certificado foi <strong>retirado</strong> em {withdrawnOn}{' '}
                e não deve mais ser utilizado.
              </Trans>
            ) : (
              <Trans>
                Este certificado foi <strong>retirado</strong> e não deve mais
                ser utilizado.
              </Trans>
            )}
          </p>
          {lifecycle?.reason && (
            <div className="rounded-md border bg-background/60 p-3">
              <p className="mb-1 text-xs font-medium">
                <Trans>Motivo da retirada:</Trans>
              </p>
              <p className="text-sm">{lifecycle.reason}</p>
            </div>
          )}
        </>
      )}
      {superseded && (
        <>
          <p className="text-sm">
            <Trans>
              Este certificado foi <strong>substituído</strong> por uma versão
              retificada.
            </Trans>
          </p>
          {job.amendmentReason && (
            <div className="rounded-md border bg-background/60 p-3">
              <p className="mb-1 text-xs font-medium">
                <Trans>Motivo da retificação:</Trans>
              </p>
              <p className="text-sm">{job.amendmentReason}</p>
            </div>
          )}
        </>
      )}
      {!superseded && inProgress && (
        <p className="text-sm">
          <Trans>
            Há uma retificação em andamento (
            <Link
              to="/dashboard/jobs/$id"
              params={{ id: inProgress.jobId }}
              className="font-medium underline"
            >
              {amendmentCode}
            </Link>
            ). Este certificado <strong>permanece válido</strong> até a emissão
            da retificação.
          </Trans>
        </p>
      )}
      {job.supersedesId && (
        <>
          <p className="text-sm">
            <Trans>
              Este certificado é uma <strong>retificação</strong> (versão{' '}
              {version}) que substitui o certificado original.
            </Trans>
          </p>
          {job.amendmentReason && !superseded && (
            <div className="rounded-md border bg-background/60 p-3">
              <p className="mb-1 text-xs font-medium">
                <Trans>Motivo da retificação:</Trans>
              </p>
              <p className="text-sm">{job.amendmentReason}</p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
