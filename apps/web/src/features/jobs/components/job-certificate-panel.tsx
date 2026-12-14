import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { FingerprintIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import {
  accreditationSealWithheldMessage,
  type ScopeVerdict,
} from '@calibra-facil/shared'
import { formatInstant } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Card, CardContent } from '@calibra-facil/ui/card'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { Spinner } from '@calibra-facil/ui/spinner'

import { LabelMenuButton } from '@/features/printing/label-menu-button'
import type { IssuedRecordActions } from '@/features/jobs/components/issued-record-overlays'
import { recordRouteId } from '@/lib/route-identifiers'
import { CertificatePreview } from './certificate-preview'
import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'

export function JobCertificatePanel({
  job,
  seal,
  status,
  inputSha256,
  onDownload,
}: {
  job: ApprovedJobRecordData & { certificateName?: string | null }
  seal: {
    accredited: boolean
    withheldReason: string | null
    verdict: ScopeVerdict
    usesSeal: boolean
  }
  status: ReactNode
  inputSha256: string | null
  onDownload: () => void
}) {
  const withheldMessage = accreditationSealWithheldMessage(seal.withheldReason)
  const withheld = withheldMessage ? translateUiText(withheldMessage) : null
  const code = job.jobId
  const issuedAt = job.approvedAt
    ? formatInstant(new Date(job.approvedAt), 'date-time')
    : null
  const hash = inputSha256 ? shortHash(inputSha256) : null

  return (
    <Card render={<section aria-label={t`Documento do certificado`} />}>
      <CardContent className="flex min-w-0 items-start gap-4 py-4">
        {job.certificateUrl ? (
          <div className="w-20 shrink-0 max-sm:w-16">
            <CertificatePreview
              job={job}
              handleDownloadCertificate={onDownload}
              hint={null}
            />
          </div>
        ) : (
          <span
            aria-hidden
            className="flex aspect-[210/297] w-20 shrink-0 items-center justify-center rounded-md border bg-muted/40 text-muted-foreground max-sm:w-16"
          >
            <CalibrationCertificateIcon className="size-6" />
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 className="font-semibold text-[0.9375rem] leading-6">
              <Link
                to="/dashboard/certificates/$id"
                params={{ id: recordRouteId(job) }}
                className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              >
                {job.certificateName ?? t`Certificado ${code}`}
              </Link>
            </h2>
            {status}
          </div>
          <p
            className="text-pretty text-muted-foreground text-sm"
            title={
              seal.accredited
                ? undefined
                : (withheld ??
                  t`A acreditação do laboratório não está ativa nas configurações.`)
            }
          >
            {issuedAt ? (
              <>
                {t`Emitido em ${issuedAt}`}
                {' · '}
              </>
            ) : null}
            {certificatePdfLabel(job)}
            {' · '}
            {issuedScopeLabel(seal)}
          </p>
          {hash ? (
            <p className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs">
              <FingerprintIcon aria-hidden className="size-3.5 shrink-0" />
              <span className="truncate">
                {t`Entrada do certificado`}{' '}
                <span
                  className="font-mono tabular-nums"
                  title={inputSha256 ?? undefined}
                >
                  {`sha256 ${hash}`}
                </span>
              </span>
            </p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

function shortHash(hash: string): string {
  return hash.length > 16 ? `${hash.slice(0, 8)}…${hash.slice(-8)}` : hash
}

export function JobLabelButton({
  job,
  actions,
}: {
  job: Pick<ApprovedJobRecordData, 'id' | 'labelUrl'>
  actions: IssuedRecordActions
}) {
  const labelBusy =
    actions.isGeneratingLabel ||
    actions.isDownloadingLabel ||
    actions.labelPending
  return (
    <LabelMenuButton
      jobId={job.id}
      className="w-full"
      pdf={{
        label: actions.labelPending
          ? t`Gerando o PDF…`
          : job.labelUrl
            ? t`Baixar PDF com QR`
            : t`Gerar PDF com QR`,
        onSelect: job.labelUrl
          ? actions.handleDownloadLabel
          : actions.handleGenerateLabel,
        ...(labelBusy
          ? { disabledReason: t`A etiqueta está sendo gerada.` }
          : {}),
      }}
    />
  )
}

export function JobCertificateRendering() {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
        <Spinner className="size-6 text-muted-foreground" />
        <p className="font-medium text-sm">
          <Trans>Gerando o certificado</Trans>
        </p>
        <p className="max-w-md text-pretty text-muted-foreground text-sm">
          <Trans>
            A aprovação foi registrada e os dados estão congelados. O
            certificado aparece aqui quando o PDF ficar pronto.
          </Trans>
        </p>
      </CardContent>
    </Card>
  )
}

export function certificatePdfLabel(
  job: Pick<ApprovedJobRecordData, 'certificateUrl' | 'certificateSigned'>,
): string {
  if (!job.certificateUrl) return t`PDF ainda não disponível`
  if (job.certificateSigned === undefined) return t`PDF emitido`
  return job.certificateSigned ? t`PDF assinado` : t`PDF sem assinatura digital`
}

function issuedScopeLabel(seal: {
  accredited: boolean
  verdict: ScopeVerdict
  usesSeal: boolean
}): string {
  if (seal.accredited) {
    if (seal.verdict === 'partly_outside') {
      return t`com a acreditação, pontos fora do escopo marcados`
    }
    return seal.usesSeal
      ? t`dentro do escopo da acreditação, com o símbolo`
      : t`dentro do escopo da acreditação`
  }
  return seal.verdict === 'not_accredited'
    ? t`sem acreditação`
    : t`fora do escopo da acreditação`
}
