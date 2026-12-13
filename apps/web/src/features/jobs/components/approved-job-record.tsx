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
import { RecordActivity } from '@/components/record/record-section'
import { registerNcAction } from '@/features/quality/register-nc-action'
import type { ApprovedJobRecordData } from '@/features/jobs/detail-model'
import {
  buildJobStageTabs,
  certificateLifecycleOf,
  defaultJobRecordTab,
  jobRecordEvents,
} from '../detail-model/record'
import type { JobDetailData } from '../job-detail-types'
import { useApprovedRecordActions } from '../use-approved-record-actions'
import { useIssuedAccreditationSeal } from '../use-issued-accreditation-seal'
import { ApprovedRecordAmendmentBanner } from './approved-record-amendment-banner'
import {
  IssuedRecordOverlays,
  issuedRecordPanelActions,
} from './issued-record-overlays'
import { JobCertificatePanel } from './job-certificate-panel'
import { JobProperties, JobRecordHeader } from './job-record-frame'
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

/**
 * The record of an approved (or superseded) calibration: the same skeleton
 * as a job under work, every stage done and the certificate the resting one.
 * Immutable (ISO/IEC 17025 7.8.8): the primary is the certificate itself
 * ("Baixar certificado"); every change goes through the certificate's
 * lifecycle in the `⋯` panel (the amendment, the withdrawal, the 7.10
 * non-conformance), each behind its dialog with a written reason and the
 * server's answer.
 */
export function ApprovedJobRecord({
  job,
  onRefresh,
}: {
  job: JobDetailData & ApprovedJobRecordData
  onRefresh: () => void
}) {
  const actions = useApprovedRecordActions({ job, onRefresh })
  const seal = useIssuedAccreditationSeal(job)
  const can = usePeekCan()
  const navigate = useNavigate()
  const model = useJobRecordModel(job)
  const lifecycle = certificateLifecycleOf(job)
  if (!model) return null
  const copy = CARD_COPY[lifecycle]
  const amendment = job.amendmentInProgress

  return (
    <>
      <RecordLayout
        header={
          <JobRecordHeader
            job={job}
            status={
              <StatusBadge
                tone={CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle)}
                description={STATUS_HELP.certificate[lifecycle]}
              >
                {CERTIFICATE_LIFECYCLE_STATUS.label(lifecycle)}
              </StatusBadge>
            }
            badges={
              actions.isOutOfToleranceAsFound ? (
                <Badge variant="error">
                  <Trans>Fora de tolerância (como encontrado)</Trans>
                </Badge>
              ) : null
            }
            actions={[
              ...issuedRecordPanelActions(job, actions, {
                download: true,
                amend: true,
                // The label is ONE command, in the certificate row's menu.
                label: false,
              }),
              registerNcAction(
                { kind: 'job', id: job.id, code: job.jobId },
                { navigate, can },
              ),
            ]}
            // The download is listed first in ⋯ too (Enter runs it).
            primaryId="download"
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
                <JobCertificatePanel job={job} seal={seal} actions={actions} />
                <JobDecisionEvidence job={job} model={model} />
              </>
            ),
          }}
        />
        <RecordActivity
          label={t`Atividade da calibração`}
          events={jobRecordEvents(job)}
        />
      </RecordLayout>
      <IssuedRecordOverlays actions={actions} onRefresh={onRefresh} />
    </>
  )
}
