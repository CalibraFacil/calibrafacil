import { HugeiconsIcon } from '@hugeicons/react'
import { Edit02Icon } from '@hugeicons/core-free-icons'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import type { JobDetailData } from '../job-detail-types'

/** Amendment info banner - ISO 17025 Clause 7.8.4.1 */
export function JobAmendmentBanner({ job }: { job: JobDetailData }) {
  return (
    <Alert variant="warning">
      <HugeiconsIcon icon={Edit02Icon} />
      <AlertTitle>
        Retificação de certificado · versão {job.amendmentNumber || 1}
      </AlertTitle>
      <AlertDescription>
        <p className="text-pretty">
          Esta calibração substituirá o certificado original quando for emitida.
          Até lá, o certificado original permanece válido.
        </p>
        {job.amendmentReason ? (
          <p className="text-pretty">
            <span className="font-medium text-foreground">Motivo:</span>{' '}
            {job.amendmentReason}
          </p>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
