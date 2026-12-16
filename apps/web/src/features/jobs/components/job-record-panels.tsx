import { useMemo } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { RecordSection } from '@/components/record/record-section'
import {
  buildJobReviewModel,
  formatDateTime,
} from '@/features/jobs/detail-model'
import { buildPointResults } from '../detail-model/point-results'
import {
  buildRecordChecks,
  engineDiagnosticsCount,
} from '../detail-model/record-checks'
import type { JobDetailData } from '../job-detail-types'
import {
  JobPointResults,
  JobTraceability,
  JobVerdictSummary,
} from './job-record-evidence'
import type { JobReviewModel } from './review-render-helpers'
import { environmentReadings } from './verdict-evidence'

export function useJobRecordModel(job: JobDetailData | null | undefined) {
  return useMemo(() => (job ? buildJobRecordModel(job) : null), [job])
}

function buildJobRecordModel(job: JobDetailData) {
  const review = buildJobReviewModel(job)
  const pointResults = buildPointResults({
    dataFields: review.reviewDataFields,
    formulas: review.reviewFormulas,
    displayData: review.displayReviewData,
    displayResults: review.displayReviewResults,
    displayUnitFor: review.displayUnitForReview,
    adjustmentRows: review.adjustmentSummaryRows,
    pointDecisions: review.verdict.pointDecisions,
    assetResolution: review.assetResolution,
  })
  const pointsRecorded = pointResults?.rows.length ?? 0
  const checks = buildRecordChecks({
    hasData: review.reviewHasData,
    hasResults: review.reviewHasResults,
    pointsCount: pointsRecorded,
    formulasCount: review.reviewFormulas.length,
    engineVersion: job.methodSnapshot.engineVersion,
    diagnosticsCount: engineDiagnosticsCount(job.results),
    standards: review.reviewStandards,
    performedAt: job.performedAt,
    environment: review.verdict.environment,
    environmentText: environmentReadings(job),
    acceptanceItems: review.acceptanceItems,
    scopeWarnings: review.quickAlertItems.filter((item) =>
      item.key.startsWith('scope-compliance'),
    ),
  })
  return { review, pointResults, pointsRecorded, checks }
}

export type JobRecordModel = ReturnType<typeof buildJobRecordModel>

export function JobDecisionEvidence({
  job,
  model,
}: {
  job: JobDetailData
  model: JobRecordModel
}) {
  return (
    <>
      <JobVerdictSummary
        job={job}
        verdict={model.review.verdict}
        pointResults={model.pointResults}
      />
      <JobPointResults review={model.review} table={model.pointResults} />
      <JobTraceability job={job} review={model.review} />
    </>
  )
}

export function JobExecutionInWork({
  job,
  model,
}: {
  job: JobDetailData
  model: JobRecordModel
}) {
  const { review, pointResults, pointsRecorded } = model
  return (
    <>
      {job.status === 'REJECTED' && job.rejectionReason ? (
        <Alert variant="error">
          <AlertTitle>
            <Trans>Devolvida para correção</Trans>
          </AlertTitle>
          <AlertDescription>
            <p className="text-pretty">{job.rejectionReason}</p>
            {job.rejectedAt ? (
              <p className="text-xs">
                {returnedText(formatDateTime(job.rejectedAt), job.rejectorName)}
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {review.reviewHasData ? (
        <JobPointResults
          review={review}
          table={pointResults}
          title={t`Leituras até agora`}
          fallbackTitle={t`Leituras até agora`}
          description={
            pointsRecorded > 0
              ? plural(pointsRecorded, {
                  0: '0 pontos registrados até agora. Resultados provisórios até o envio.',
                  one: '# ponto registrado até agora. Resultados provisórios até o envio.',
                  other:
                    '# pontos registrados até agora. Resultados provisórios até o envio.',
                })
              : t`Resultados provisórios até o envio.`
          }
        />
      ) : (
        <RecordSection title={t`Leituras`}>
          <p className="text-pretty text-muted-foreground text-sm">
            {job.status === 'CANCELED'
              ? t`A calibração foi cancelada antes de ter leituras.`
              : t`Nenhuma leitura registrada ainda. A execução acontece na bancada.`}
          </p>
        </RecordSection>
      )}
      <JobTraceability job={job} review={review} showCriteria />
    </>
  )
}

export function JobExecutionDone({
  job,
  review,
}: {
  job: JobDetailData
  review: JobReviewModel
}) {
  return (
    <>
      <p className="text-pretty text-muted-foreground text-sm">
        {executedText(job)}{' '}
        <Trans>As leituras e os resultados estão na revisão.</Trans>
      </p>
      <JobTraceability job={job} review={review} showCriteria />
    </>
  )
}

function returnedText(when: string, rejectorName: string | null | undefined) {
  return rejectorName
    ? t`Devolvida em ${when} por ${rejectorName}`
    : t`Devolvida em ${when}`
}

function executedText(
  job: Pick<JobDetailData, 'performedAt' | 'technicianName'>,
) {
  if (!job.performedAt) return t`Execução concluída.`
  const when = formatDateTime(job.performedAt)
  const technician = job.technicianName
  return technician
    ? t`Executada por ${technician} em ${when}.`
    : t`Executada em ${when}.`
}
