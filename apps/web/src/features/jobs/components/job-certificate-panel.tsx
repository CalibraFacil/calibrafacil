import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { accreditationSealWithheldMessage } from '@calibra-facil/shared'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { Card, CardContent } from '@calibra-facil/ui/card'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { Spinner } from '@calibra-facil/ui/spinner'

import { LabelMenuButton } from '@/features/printing/label-menu-button'
import type { IssuedRecordActions } from '@/features/jobs/components/issued-record-overlays'
import { jobRouteId } from '@/lib/route-identifiers'
import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'

/**
 * The Certificado stage of an issued calibration (direction B): the
 * certificate as ONE compact row above the evidence it states, so the
 * results stay in the first screen: its name (a link to the certificate's
 * own record, where the document is drawn page by page and its release to
 * the customer lives), the one fact the PDF states that the page does not
 * (the accreditation seal), and ONE action, the label (a menu: thermal printer or the QR PDF). Read-only and
 * without repeats: the download is the record's primary (in the rail), what
 * may change it (retificação) is the rail's sentence and the `⋯` panel, when
 * and by whom it was issued is the Atividade.
 */
export function JobCertificatePanel({
  job,
  seal,
  actions,
}: {
  job: ApprovedJobRecordData & { certificateName?: string | null }
  seal: {
    accredited: boolean
    withheldReason: string | null
    /** Cgcre (the seal) or another body (the accreditation as text). */
    usesSeal: boolean
  }
  actions: IssuedRecordActions
}) {
  const labelBusy =
    actions.isGeneratingLabel ||
    actions.isDownloadingLabel ||
    actions.labelPending
  const withheldMessage = accreditationSealWithheldMessage(seal.withheldReason)
  const withheld = withheldMessage ? translateUiText(withheldMessage) : null
  const code = job.jobId

  return (
    <Card render={<section aria-label={t`Documento do certificado`} />}>
      <CardContent className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-3 py-4">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-lg border bg-muted/40 text-muted-foreground"
        >
          <CalibrationCertificateIcon className="size-5" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="font-semibold text-[0.9375rem] leading-6">
            <Link
              to="/dashboard/certificates/$id"
              params={{ id: jobRouteId(job) }}
              className="rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {job.certificateName ?? t`Certificado ${code}`}
            </Link>
          </h2>
          {/* One line; why the seal is withheld is its tooltip (the
              certificate record and the settings say it in full). */}
          <p
            className="truncate text-muted-foreground text-sm"
            title={
              seal.accredited
                ? undefined
                : (withheld ??
                  t`A acreditação do laboratório não está ativa nas configurações.`)
            }
          >
            {certificatePdfLabel(job)}
            {' · '}
            {seal.usesSeal
              ? seal.accredited
                ? t`com o símbolo de acreditação`
                : t`sem o símbolo de acreditação`
              : seal.accredited
                ? t`com a acreditação`
                : t`sem a acreditação`}
          </p>
        </div>
        {/* On a phone the action wraps to its own row, full width. */}
        <div className="shrink-0 max-sm:basis-full">
          <LabelMenuButton
            jobId={job.id}
            className="max-sm:w-full"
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
        </div>
      </CardContent>
    </Card>
  )
}

/** The Certificado stage while the PDF renders after the approval. */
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

/**
 * What the PDF is: "assinado" only when the server says it carries an
 * ICP-Brasil signature; a PDF issued without an A1 certificate says so, as
 * the public verification page does.
 */
export function certificatePdfLabel(
  job: Pick<ApprovedJobRecordData, 'certificateUrl' | 'certificateSigned'>,
): string {
  if (!job.certificateUrl) return t`PDF ainda não disponível`
  if (job.certificateSigned === undefined) return t`PDF emitido`
  return job.certificateSigned ? t`PDF assinado` : t`PDF sem assinatura digital`
}
