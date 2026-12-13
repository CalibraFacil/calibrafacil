import { PencilIcon } from 'lucide-react'
import { Trans } from '@lingui/react/macro'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import type { JobDetailData } from '../job-detail-types'

/** Amendment info banner - ISO 17025 Clause 7.8.4.1 */
export function JobAmendmentBanner({ job }: { job: JobDetailData }) {
  const version = job.amendmentNumber || 1
  return (
    <Alert variant="warning">
      <PencilIcon />
      <AlertTitle>
        <Trans>Retificação de certificado · versão {version}</Trans>
      </AlertTitle>
      <AlertDescription>
        <p className="text-pretty">
          <Trans>
            Esta calibração substituirá o certificado original quando for
            emitida. Até lá, o certificado original permanece válido.
          </Trans>
        </p>
        {job.amendmentReason ? (
          <p className="text-pretty">
            <span className="font-medium text-foreground">
              <Trans>Motivo:</Trans>
            </span>{' '}
            {job.amendmentReason}
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
