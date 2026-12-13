import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useCallback, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { EyeIcon, FileDownIcon } from 'lucide-react'
import { CERTIFICATE_LIFECYCLE_STATUS } from '@calibra-facil/schemas'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { usePeekCan } from '@/components/list/peek-access'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { CertificateReleaseSlot } from '@/features/certificates/components/release-slot'
import { ApprovedRecordAmendmentBanner } from '@/features/jobs/components/approved-record-amendment-banner'
import { CertificatePreview } from '@/features/jobs/components/certificate-preview'
import {
  IssuedRecordOverlays,
  issuedRecordPanelActions,
} from '@/features/jobs/components/issued-record-overlays'
import {
  formatDateTime,
  type ApprovedJobRecordData,
} from '@/features/jobs/detail-model'
import {
  certificateLifecycleOf,
  jobRecordEvents,
} from '@/features/jobs/detail-model/record'
import { isApprovedJobRecordData } from '@/features/jobs/job-detail-guards'
import type { JobDetailData } from '@/features/jobs/job-detail-types'
import { jobKeys } from '@/features/jobs/keys'
import { useJobDetailData } from '@/features/jobs/queries'
import { useApprovedRecordActions } from '@/features/jobs/use-approved-record-actions'
import { useIssuedAccreditationSeal } from '@/features/jobs/use-issued-accreditation-seal'
import { apiRouteParam, jobRouteId } from '@/lib/route-identifiers'

import { certificateTitleOf } from './components/columns'
import { STATUS_HELP } from '@/lib/status-help'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { NextActionCard } from '@/components/record/next-action-card'
import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { RecordLayout } from '@/components/record/record-layout'
import {
  RecordActivity,
  RecordSection,
} from '@/components/record/record-section'

/**
 * The record of one certificate (spec §2.6, §4 identity object; direction
 * B): keyed by the calibration that issued it. Immutable: the certificate changes only through its lifecycle
 * (rectify, withdraw, the 7.10 NC), each in its existing dialog with a written
 * reason; the page shows what the server confirmed.
 */
export function CertificateRecordPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const {
    data: job,
    isLoading,
    error,
  } = useJobDetailData({
    id,
    apiJobId: apiRouteParam(id),
    refetchWhileGeneratingPdf: true,
  })
  const jobCode = job?.jobId ?? ''
  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: jobKeys.detail(id) })
  }, [queryClient, id])

  if (isLoading) return <CertificateRecordSkeleton />

  if (error || !job) {
    return (
      <PageContainer>
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível abrir o certificado`}</AlertTitle>
          <AlertDescription>
            {error?.message || t`Certificado não encontrado.`}
          </AlertDescription>
          <div className="mt-2">
            <Button
              variant="outline"
              size="sm"
              render={<Link to="/dashboard/certificates" />}
            >
              {t`Voltar aos certificados`}
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  if (
    (job.status !== 'APPROVED' && job.status !== 'SUPERSEDED') ||
    !isApprovedJobRecordData(job)
  ) {
    return (
      <PageContainer>
        <EmptyState
          icon={CalibrationCertificateIcon}
          title={t`Esta calibração ainda não emitiu certificado`}
          description={t`O certificado é emitido quando a calibração é aprovada na revisão técnica e o PDF fica pronto.`}
          actions={
            <Button
              variant="outline"
              render={<Link to="/dashboard/jobs/$id" params={{ id }} />}
            >
              {t`Abrir calibração ${jobCode}`}
            </Button>
          }
        />
      </PageContainer>
    )
  }

  return <IssuedCertificateRecord job={job} onRefresh={refresh} />
}

function cardCopy(lifecycle: 'ISSUED' | 'SUPERSEDED' | 'WITHDRAWN') {
  switch (lifecycle) {
    case 'ISSUED':
      return {
        title: t`Certificado em vigor`,
        description: t`O documento a entregar ao cliente. Correções só por retificação (menu ⋯).`,
      }
    case 'SUPERSEDED':
      return {
        title: t`Certificado substituído`,
        description: t`Uma retificação emitiu um novo certificado; este fica como registro histórico.`,
      }
    case 'WITHDRAWN':
      return {
        title: t`Certificado retirado`,
        description: t`Não vale mais como evidência de calibração; o registro continua para auditoria.`,
      }
  }
}

/**
 * An issued certificate (direction B): the header (the certificate, its
 * lifecycle badge, the customer · instrument · serial), the amendment notice
 * when there is one, then the document itself (pdf.js), its release to the
 * customer and the activity, beside the rail (download, then the issue facts).
 * Immutable: every change goes through the lifecycle commands in `⋯`
 * (retificar, retirar, NC 7.10), each in its existing dialog with a reason.
 */
function IssuedCertificateRecord({
  job,
  onRefresh,
}: {
  job: JobDetailData & ApprovedJobRecordData
  onRefresh: () => void
}) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const actions = useApprovedRecordActions({ job, onRefresh })
  const seal = useIssuedAccreditationSeal(job)
  const lifecycle = certificateLifecycleOf(job)
  const title = certificateTitleOf(job)
  const routeId = jobRouteId(job)
  const revision = job.supersedesId ? job.amendmentNumber || 1 : 0
  const events = jobRecordEvents(job)
  const copy = cardCopy(lifecycle)
  const serialNumber = job.assetSerialNumber
  const revisionLabel = t`Rev. ${revision}`
  const panel = [
    ...issuedRecordPanelActions(job, actions, {
      download: true,
      amend: true,
    }),
    {
      id: 'open-job',
      label: t`Abrir calibração`,
      icon: <EyeIcon />,
      onSelect: () =>
        void navigate({ to: '/dashboard/jobs/$id', params: { id: routeId } }),
    },
  ]
  const method = job.methodSnapshot
  const engineVersion = method.engineVersion ?? ''
  const methodName = method.methodName
  const methodVersion = method.methodVersion

  const identity: Array<{ key: string; node: ReactNode }> = []
  if (job.customerName) {
    identity.push({
      key: 'customer',
      node: (
        <Link
          to="/dashboard/clients/$id/overview"
          params={{
            id: clientRouteId({
              name: job.customerName,
              taxId: job.customerTaxId,
            }),
          }}
          className="hover:text-foreground hover:underline"
        >
          {job.customerName}
        </Link>
      ),
    })
  }
  if (job.assetName || job.assetTag) {
    identity.push({
      key: 'instrument',
      node: (
        <Link
          to="/dashboard/assets/$id"
          params={{
            id: job.assetTag
              ? assetRouteId({ tag: job.assetTag })
              : String(job.assetId),
          }}
          className="hover:text-foreground hover:underline"
        >
          {job.assetName ?? job.assetTag}
          {job.assetName && job.assetTag ? (
            <span className="ms-1.5 font-mono text-[0.8125rem] tabular-nums">
              {job.assetTag}
            </span>
          ) : null}
        </Link>
      ),
    })
  }
  if (job.assetSerialNumber) {
    identity.push({
      key: 'serial',
      node: (
        <span>
          <Trans>
            série{' '}
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {serialNumber}
            </span>
          </Trans>
        </span>
      ),
    })
  }

  return (
    <>
      <RecordLayout
        header={
          <RecordHeader
            label={t`Dados do certificado`}
            back={{
              label: t`Certificados`,
              render: <Link to="/dashboard/certificates" />,
            }}
            title={title}
            code={title.includes(job.jobId) ? null : job.jobId}
            status={
              <StatusBadge
                tone={CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle)}
                description={STATUS_HELP.certificate[lifecycle]}
              >
                {CERTIFICATE_LIFECYCLE_STATUS.label(lifecycle)}
              </StatusBadge>
            }
            identity={identity}
            actions={panel}
            actionsLabel={t`Ações do certificado`}
            // The download is listed first in ⋯ too (Enter runs it).
            primaryId="download"
          />
        }
        notices={
          job.supersedesId ||
          job.supersededById ||
          job.amendmentInProgress ||
          actions.isWithdrawn ? (
            <ApprovedRecordAmendmentBanner job={job} />
          ) : null
        }
        rail={
          <>
            <NextActionCard
              title={copy.title}
              description={
                lifecycle === 'ISSUED' && job.amendmentInProgress
                  ? t`Em vigor até a emissão da retificação em andamento.`
                  : copy.description
              }
              primary={
                <PrimaryCommandButton
                  // A superseded or withdrawn certificate is evidence, no
                  // longer the document to hand out: not an ink command.
                  variant={lifecycle === 'ISSUED' ? undefined : 'outline'}
                  pending={actions.isDownloading}
                  onClick={actions.handleDownloadCertificate}
                  disabledReason={
                    job.certificateUrl
                      ? undefined
                      : t`O PDF do certificado ainda não está disponível.`
                  }
                >
                  <FileDownIcon />
                  {t`Baixar certificado`}
                </PrimaryCommandButton>
              }
            />
            <PropertiesList>
              <Property
                label={t({ message: 'Revisão', context: 'revision number' })}
                detail={revision === 0 ? t`emissão original` : t`retificação`}
              >
                <span className="font-mono text-[0.8125rem] tabular-nums">
                  {revisionLabel}
                </span>
              </Property>
              <Property
                label={t`Aprovação`}
                detail={job.approvedAt ? formatDateTime(job.approvedAt) : null}
              >
                {job.approverName}
              </Property>
              <Property label={t`Técnico`} empty={t`Sem técnico`}>
                {job.technicianName}
              </Property>
              <Property
                label={t`Método`}
                detail={
                  method.engineVersion ? t`Motor GUM ${engineVersion}` : null
                }
              >
                {t`${methodName}, rev. ${methodVersion}`}
              </Property>
              {/* Cgcre prints the seal; another body prints the
                  accreditation as text (the body frozen with it). */}
              <Property label={seal.usesSeal ? t`Selo` : t`Acreditação`}>
                {seal.usesSeal
                  ? seal.accredited
                    ? t`Com o símbolo de acreditação`
                    : t`Sem o símbolo de acreditação`
                  : seal.accredited
                    ? t`Com a acreditação`
                    : t`Sem a acreditação`}
              </Property>
              <Property label={t`Verificação`}>
                {/* [API] The job detail does not return the verification
                    token, so the page cannot build the public link. */}
                {t`Pelo QR code impresso no certificado`}
              </Property>
            </PropertiesList>
          </>
        }
        phoneBar
      >
        <RecordSection
          title={t`Documento`}
          description={t`O PDF emitido, como o cliente o recebe. Clique na página para ver todas.`}
        >
          <div className="w-full max-w-md">
            {job.certificateUrl ? (
              <CertificatePreview
                job={job}
                handleDownloadCertificate={actions.handleDownloadCertificate}
                hint={null}
              />
            ) : (
              <p className="text-muted-foreground text-sm">
                {t`O PDF do certificado ainda não está disponível.`}
              </p>
            )}
          </div>
        </RecordSection>
        {/* The release to the customer ("Liberado", "Retido para
            pagamento"), only for a role that may read it, and read only
            when asked: the release answers 404 until it is evaluated, so
            the page fires no failing request on load. */}
        {can({ financial: ['read'] }) ? (
          <RecordSection
            title={t`Liberação ao cliente`}
            description={t`Se o cliente já pode baixar o certificado, conforme a política de liberação.`}
          >
            <CertificateReleaseSlot
              calibrationJobId={job.id}
              jobStatus={job.status}
              mode="on-demand"
              triggerLabel={t`Consultar a liberação`}
            />
          </RecordSection>
        ) : null}
        <RecordActivity label={t`Atividade do certificado`} events={events} />
      </RecordLayout>
      <IssuedRecordOverlays actions={actions} onRefresh={onRefresh} />
    </>
  )
}

function CertificateRecordSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <Skeleton className="h-5 w-28" />
      <Skeleton className="h-14 w-2/3" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-[32rem] w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    </PageContainer>
  )
}
