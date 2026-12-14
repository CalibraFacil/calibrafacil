import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Timeline, type TimelineEvent } from '@calibra-facil/ui/record-timeline'
import { StageTracker } from '@calibra-facil/ui/stage-tracker'
import {
  StatusBadge,
  StatusBadgeFocusable,
} from '@calibra-facil/ui/status-badge'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'

import { buildJobReviewModel } from '@/features/jobs/detail-model'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { jobStages } from '@/features/jobs/peek-model'
import { ReviewEvidenceMain } from '@/features/jobs/components/review-evidence-main'
import type { JobReviewModel } from '@/features/jobs/components/review-render-helpers'
import {
  UNBOXED_DETAILS_LIST,
  VerdictFacts,
  VerdictRow,
  decisionRuleText,
  environmentReadings,
} from '@/features/jobs/components/verdict-evidence'
import type { JobDetailData } from '@/features/jobs/job-detail-types'
import { VERDICT_PRESENTATION } from '@/features/jobs/verdict-presentation'

import {
  buildComparisonRows,
  jobPageId,
  standardValidityAt,
} from '../review-model'
import { useLastApprovedCalibration } from '../queries'
import { PointMap } from './point-map'

/**
 * The evidence a reviewer decides a calibration on (spec §3.4): the verdict
 * with its decision rule, the expanded uncertainty, who did it and when, the
 * standards' validity on the day, the readings (the job page's own review
 * evidence), the instrument's last approved calibration beside this one, and
 * the record's dated events. Nothing here computes: it re-presents the
 * engine's stored results.
 */
export function CalibrationEvidence({
  job,
  review,
  organizationId,
}: {
  job: JobDetailData
  review: JobReviewModel
  organizationId: string | null
}) {
  const methodName = job.methodSnapshot.methodName
  const methodVersion = job.methodSnapshot.methodVersion
  const methodLabel = t`${methodName} · Rev. ${methodVersion}`

  return (
    <div className="@container relative flex min-w-0 flex-col gap-6 px-(--page-gutter) py-5">
      <header className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
            {job.jobId}
          </span>
          {/* Not in a row: the pill is a tab stop and opens on tap. */}
          <StatusBadgeFocusable>
            <JobStatusBadge status={job.status} />
          </StatusBadgeFocusable>
          <Badge variant="outline">
            <Trans>Rev. {methodVersion}</Trans>
          </Badge>
        </div>
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-balance font-semibold text-xl leading-tight">
              {job.assetName ?? t`Instrumento`}
              {job.assetTag ? (
                <span className="ms-2 font-mono font-normal text-[0.8125rem] text-muted-foreground tabular-nums">
                  {job.assetTag}
                </span>
              ) : null}
            </h2>
            <p className="mt-1 text-muted-foreground text-sm">
              {job.customerName ?? t`Cliente não informado`}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            render={
              <Link
                to="/dashboard/jobs/$id"
                params={{ id: jobPageId(job.jobId) }}
              />
            }
          >
            <Trans>Abrir calibração</Trans>
          </Button>
        </div>
        {/* The peek's labelled stage list (P1), not an unlabelled bar. */}
        <StageTracker
          className="max-w-xs"
          label={t`Etapas da calibração`}
          stages={jobStages(job)}
          variant="list"
        />
      </header>

      <VerdictRow
        verdict={review.verdict}
        decisionRule={decisionRuleText(job, review.verdict)}
        headingId="review-verdict"
      />

      <PointMap review={review} />

      <div className="grid min-w-0 gap-x-6 gap-y-5 @3xl:grid-cols-2">
        <VerdictFacts
          verdict={review.verdict}
          environment={environmentReadings(job)}
        />
        <DetailsSection title={t`Execução`}>
          <DetailsList className={UNBOXED_DETAILS_LIST}>
            <DetailsItem label={t`Método`}>{methodLabel}</DetailsItem>
            <DetailsItem label={t`Executada por`}>
              {job.technicianName ?? t`Não informado`}
            </DetailsItem>
            <DetailsItem label={t`Executada em`}>
              {formatInstant(job.performedAt, 'date-time', {
                empty: t`Não informada`,
              })}
            </DetailsItem>
            <DetailsItem label={t`Criada em`}>
              {formatInstant(job.createdAt, 'date-time')}
            </DetailsItem>
            <DetailsItem label={t`Última atualização`}>
              {formatInstant(job.updatedAt, 'date-time')}
            </DetailsItem>
          </DetailsList>
        </DetailsSection>
      </div>

      <StandardsValidity job={job} />

      <ReviewEvidenceMain review={review} surface="plain" />

      <LastCalibrationComparison
        job={job}
        review={review}
        organizationId={organizationId}
      />

      <section
        className="flex flex-col gap-3 border-t pt-6"
        aria-labelledby="review-history"
      >
        <h3 id="review-history" className="font-semibold text-[0.9375rem]">
          <Trans>Histórico</Trans>
        </h3>
        <Timeline
          label={t`Histórico da calibração`}
          events={jobEvents(job)}
          density="compact"
          groupByDay
          headingLevel={4}
          empty={
            <p className="text-muted-foreground text-sm">
              <Trans>Sem eventos datados.</Trans>
            </p>
          }
        />
      </section>
    </div>
  )
}

function StandardsValidity({ job }: { job: JobDetailData }) {
  const standards = job.standardsSnapshot ?? []
  return (
    <section
      className="flex flex-col gap-3 border-t pt-6"
      aria-labelledby="review-validity"
    >
      <div>
        <h3 id="review-validity" className="font-semibold text-[0.9375rem]">
          <Trans>Padrões na data da execução</Trans>
        </h3>
        <p className="text-muted-foreground text-sm">
          <Trans>
            Validade de cada padrão no dia em que a calibração foi executada.
          </Trans>
        </p>
      </div>
      {standards.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          <Trans>Nenhum padrão vinculado a esta calibração.</Trans>
        </p>
      ) : (
        <ul className="divide-y">
          {standards.map((standard) => {
            const validity = standardValidityAt(standard, job.performedAt)
            return (
              <li
                key={standard.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-sm">
                    {standard.name}
                  </p>
                  <p className="font-mono text-muted-foreground text-xs tabular-nums">
                    {standard.certificateNumber}
                  </p>
                </div>
                <StatusBadge
                  tone={
                    validity.state === 'valid'
                      ? 'ok'
                      : validity.state === 'expired'
                        ? 'critical'
                        : 'neutral'
                  }
                >
                  {validityText(validity)}
                </StatusBadge>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function LastCalibrationComparison({
  job,
  review,
  organizationId,
}: {
  job: JobDetailData
  review: JobReviewModel
  organizationId: string | null
}) {
  const last = useLastApprovedCalibration({
    organizationId,
    assetId: job.assetId,
    currentJobId: job.jobId,
  })
  const previousReview = last.previousDetail
    ? buildJobReviewModel(last.previousDetail)
    : null
  const rows = previousReview
    ? buildComparisonRows(
        review.adjustmentSummaryRows,
        previousReview.adjustmentSummaryRows,
      )
    : []
  const previousVerdict = previousReview
    ? VERDICT_PRESENTATION[previousReview.verdict.level]
    : null
  const previousCertificate = last.previous?.certificateName
  const previousApprovedOn = formatInstant(last.previous?.approvedAt, 'date')

  return (
    <section
      className="flex flex-col gap-3 border-t pt-6"
      aria-labelledby="review-last"
    >
      <div>
        <h3 id="review-last" className="font-semibold text-[0.9375rem]">
          <Trans>Última calibração deste instrumento</Trans>
        </h3>
        <p className="text-muted-foreground text-sm">
          <Trans>
            A calibração aprovada mais recente do mesmo instrumento, para
            comparar.
          </Trans>
        </p>
      </div>
      {last.isLoading ? (
        <p className="text-muted-foreground text-sm">
          <Trans>Carregando…</Trans>
        </p>
      ) : last.error ? (
        <p className="text-muted-foreground text-sm">
          <Trans>Não foi possível ler a última calibração.</Trans>
        </p>
      ) : !last.previous ? (
        <p className="text-muted-foreground text-sm">
          <Trans>Não há outra calibração aprovada deste instrumento.</Trans>
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <Link
              to="/dashboard/jobs/$id"
              params={{ id: jobPageId(last.previous.jobId) }}
              className="font-mono text-link text-[0.8125rem] tabular-nums underline-offset-2 hover:underline"
            >
              {last.previous.jobId}
            </Link>
            {previousCertificate ? (
              <span className="text-muted-foreground">
                <Trans>
                  Certificado{' '}
                  <span className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                    {previousCertificate}
                  </span>
                </Trans>
              </span>
            ) : null}
            <span className="text-muted-foreground">
              <Trans>
                aprovada em{' '}
                <span className="text-[0.8125rem] text-foreground tabular-nums">
                  {previousApprovedOn}
                </span>
              </Trans>
            </span>
            {previousVerdict ? (
              <StatusBadge tone={previousVerdict.tone}>
                {previousVerdict.label}
              </StatusBadge>
            ) : null}
          </div>
          {rows.length > 0 ? (
            <TableFrame label={t`Erro por ponto: agora e na última calibração`}>
              <TableHeader>
                <TableRow>
                  <TableHead numeric>
                    <Trans>Ponto</Trans>
                  </TableHead>
                  <TableHead numeric>
                    <Trans>Erro agora</Trans>
                  </TableHead>
                  <TableHead numeric>
                    <Trans>Erro na última</Trans>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.key}>
                    <TableCell numeric className="font-mono">
                      {row.point}
                    </TableCell>
                    <TableCell numeric className="font-mono">
                      {row.current}
                    </TableCell>
                    <TableCell
                      numeric
                      className="font-mono text-muted-foreground"
                    >
                      {row.previous ?? t`ponto não medido`}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          ) : (
            <p className="text-muted-foreground text-sm">
              <Trans>
                Os pontos desta calibração não têm erro por ponto para comparar.
              </Trans>
            </p>
          )}
        </>
      )}
    </section>
  )
}

function validityText(validity: ReturnType<typeof standardValidityAt>) {
  const date = formatCalendarDate(validity.validUntil, 'date')
  return validity.state === 'valid'
    ? t`Válido até ${date}`
    : validity.state === 'expired'
      ? t`Vencido em ${date}`
      : t`Validade não informada`
}

function jobEvents(job: JobDetailData): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: 'created',
      type: 'created',
      title: t`Calibração criada`,
      at: job.createdAt,
    },
  ]
  if (job.performedAt) {
    events.push({
      id: 'performed',
      type: 'status',
      title: t`Execução registrada`,
      actor: job.technicianName ?? undefined,
      at: job.performedAt,
      tone: 'info',
    })
  }
  if (job.rejectedAt) {
    events.push({
      id: 'rejected',
      type: 'status',
      title: t`Devolvida para correção`,
      actor: job.rejectorName ?? undefined,
      at: job.rejectedAt,
      tone: 'warning',
      ...(job.rejectionReason ? { detail: job.rejectionReason } : {}),
    })
  }
  if (job.approvedAt) {
    events.push({
      id: 'approved',
      type: 'signed',
      title: t`Aprovada`,
      actor: job.approverName ?? undefined,
      at: job.approvedAt,
      tone: 'ok',
    })
  }
  events.push({
    id: 'updated',
    type: 'other',
    title: t`Última atualização do registro`,
    at: job.updatedAt,
  })
  // oxlint-disable-next-line unicorn/no-array-sort -- toSorted needs es2023; `events` is built here.
  return events.sort(
    (a, b) => Date.parse(String(b.at)) - Date.parse(String(a.at)),
  )
}
