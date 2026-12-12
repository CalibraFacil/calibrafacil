import { useMemo } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { pluralize } from '@calibra-facil/shared/format'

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

/**
 * What every state of the calibration record is drawn from, derived once:
 * the review model (readings, results, verdict via `decidePoint`), the
 * per-point table, and the checks the decision card summarizes.
 */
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

/**
 * The evidence a decision rests on, in reading order (principle 9): the
 * verdict and the hero readout, the per-point results (raw readings and the
 * budget behind one disclosure), then the traceability.
 */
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

/**
 * The Execução stage while the job is being executed (or was returned): why
 * it came back, the readings so far (provisional until it is sent), and the
 * traceability the bench will rely on (a standard expiring soon is flagged).
 */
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
          <AlertTitle>Devolvida para correção</AlertTitle>
          <AlertDescription>
            <p className="text-pretty">{job.rejectionReason}</p>
            {job.rejectedAt ? (
              <p className="text-xs">
                Devolvida em {formatDateTime(job.rejectedAt)}
                {job.rejectorName ? ` por ${job.rejectorName}` : ''}
              </p>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
      {review.reviewHasData ? (
        <JobPointResults
          review={review}
          table={pointResults}
          title="Leituras até agora"
          fallbackTitle="Leituras até agora"
          description={
            pointsRecorded > 0
              ? `${pluralize(pointsRecorded, 'ponto registrado', 'pontos registrados')} até agora. Resultados provisórios até o envio.`
              : 'Resultados provisórios até o envio.'
          }
        />
      ) : (
        <RecordSection title="Leituras">
          <p className="text-pretty text-muted-foreground text-sm">
            {job.status === 'CANCELED'
              ? 'A calibração foi cancelada antes de ter leituras.'
              : 'Nenhuma leitura registrada ainda. A execução acontece na bancada.'}
          </p>
        </RecordSection>
      )}
      <JobTraceability job={job} review={review} showCriteria />
    </>
  )
}

/**
 * The Execução stage once it is done: who executed it and when, and what the
 * execution rested on (the method's criteria, standards, environment,
 * specifications). The readings are the next stage's evidence.
 */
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
        {job.performedAt
          ? `Executada${job.technicianName ? ` por ${job.technicianName}` : ''} em ${formatDateTime(job.performedAt)}.`
          : 'Execução concluída.'}{' '}
        As leituras e os resultados estão na revisão.
      </p>
      <JobTraceability job={job} review={review} showCriteria />
    </>
  )
}
