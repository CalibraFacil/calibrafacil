import { useNavigate } from '@tanstack/react-router'
import { FileDownIcon } from 'lucide-react'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { CERTIFICATE_LIFECYCLE_STATUS } from '@calibra-facil/schemas'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { usePeekCan } from '@/components/list/peek-access'
import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import { registerNcAction } from '@/features/quality/register-nc-action'
import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'
import {
  buildJobStageTabs,
  certificateLifecycleOf,
  defaultJobRecordTab,
} from '../detail-model/record'
import type { JobDetailData } from '../job-detail-types'
import { useApprovedRecordActions } from '../use-approved-record-actions'
import { useIssuedAccreditationSeal } from '../use-issued-accreditation-seal'
import { ApprovedRecordAmendmentBanner } from './approved-record-amendment-banner'
import {
  IssuedRecordOverlays,
  issuedRecordPanelActions,
} from './issued-record-overlays'
import { JobCertificatePanel, JobLabelButton } from './job-certificate-panel'
import {
  JobProperties,
  JobRecordTitle,
  JobRecordTopBar,
} from './job-record-frame'
import {
  approvalInputSha256,
  JobActivity,
  useJobActivityData,
} from './job-activity'
import {
  JobDecisionEvidence,
  JobExecutionDone,
  useJobRecordModel,
} from './job-record-panels'
import { STATUS_HELP } from '@/lib/status-help'

const CARD_COPY = {
  ISSUED: {
    title: msg`Certificado emitido`,
    description: msg`Em vigor para este instrumento. Correções só por retificação (menu ⋯).`,
  },
  SUPERSEDED: {
    title: msg`Certificado substituído`,
    description: msg`Uma retificação emitiu um novo certificado; este fica como registro histórico.`,
  },
  WITHDRAWN: {
    title: msg`Certificado retirado`,
    description: msg`Não vale mais como evidência de calibração; o registro continua para auditoria.`,
  },
} as const

export function ApprovedJobRecord({
  job,
  routeId,
  apiJobId,
  onRefresh,
}: {
  job: JobDetailData & ApprovedJobRecordData
  routeId: string
  apiJobId: string
  onRefresh: () => void
}) {
  const { activity } = useJobActivityData(job, apiJobId)
  const actions = useApprovedRecordActions({ job, onRefresh })
  const seal = useIssuedAccreditationSeal(job)
  const can = usePeekCan()
  const navigate = useNavigate()
  const model = useJobRecordModel(job)
  const lifecycle = certificateLifecycleOf(job)
  if (!model) return null
  const copy = CARD_COPY[lifecycle]
  const amendment = job.amendmentInProgress
  const lifecycleBadge = (
    <StatusBadge
      tone={CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle)}
      description={STATUS_HELP.certificate[lifecycle]}
    >
      {CERTIFICATE_LIFECYCLE_STATUS.label(lifecycle)}
    </StatusBadge>
  )

  return (
    <>
      <RecordLayout
        topBar={
          <JobRecordTopBar
            job={job}
            routeId={routeId}
            actions={[
              ...issuedRecordPanelActions(job, actions, {
                download: true,
                amend: true,
                label: false,
              }),
              registerNcAction(
                { kind: 'job', id: job.id, code: job.jobId },
                { navigate, can },
              ),
            ]}
            primaryId="download"
          />
        }
        header={
          <JobRecordTitle
            job={job}
            badges={
              actions.isOutOfToleranceAsFound ? (
                <Badge variant="error">
                  <Trans>Fora de tolerância (como encontrado)</Trans>
                </Badge>
              ) : null
            }
          />
        }
        notices={
          job.supersedesId ||
          job.supersededById ||
          amendment ||
          actions.isWithdrawn ? (
            <ApprovedRecordAmendmentBanner job={job} />
          ) : null
        }
        rail={
          <>
            <NextActionCard
              title={i18n._(copy.title)}
              description={
                lifecycle === 'ISSUED' && amendment
                  ? t`Em vigor até a emissão da retificação em andamento.`
                  : i18n._(copy.description)
              }
              primary={
                <PrimaryCommandButton
                  onClick={actions.handleDownloadCertificate}
                  disabled={!job.certificateUrl}
                  pending={actions.isDownloading}
                >
                  <FileDownIcon />
                  <Trans>Baixar certificado</Trans>
                </PrimaryCommandButton>
              }
              secondary={<JobLabelButton job={job} actions={actions} />}
            />
            <JobProperties job={job} />
          </>
        }
        phoneBar
      >
        <RecordStages
          key={job.status}
          label={t`Etapas da calibração`}
          stages={buildJobStageTabs(job)}
          defaultValue={defaultJobRecordTab(job.status)}
          panels={{
            execution: <JobExecutionDone job={job} review={model.review} />,
            review: <JobDecisionEvidence job={job} model={model} />,
            certificate: (
              <>
                <JobCertificatePanel
                  job={job}
                  seal={seal}
                  status={lifecycleBadge}
                  inputSha256={approvalInputSha256(activity.data)}
                  onDownload={actions.handleDownloadCertificate}
                />
                <JobDecisionEvidence job={job} model={model} />
              </>
            ),
          }}
        />
        <JobActivity job={job} apiJobId={apiJobId} />
      </RecordLayout>
      <IssuedRecordOverlays actions={actions} onRefresh={onRefresh} />
    </>
  )
}
