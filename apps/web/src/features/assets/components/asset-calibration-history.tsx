import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { FileDownIcon } from 'lucide-react'

import type { JobListItem } from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { toast } from '@calibra-facil/ui/toast-facade'

import { InlineLoadError } from '@/components/record/inline-load-error'
import { ASSET_HISTORY_LIMIT } from '@/features/assets/queries'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { buildJobReviewModel } from '@/features/jobs/detail-model'
import {
  getJobCertificateDownloadUrl,
  jobDetailQueryOptions,
} from '@/features/jobs/queries'
import { VERDICT_PRESENTATION } from '@/features/jobs/verdict-presentation'
import { apiRouteParam, jobRouteId } from '@/lib/route-identifiers'

type HistoryJob = JobListItem

function jobDate(job: HistoryJob): string {
  return formatInstant(job.performedAt ?? job.createdAt, 'date')
}

/**
 * The verdict and U of an approved calibration. The list carries neither
 * ([API]: `jobs.list` has no verdict or U), so each approved row reads its
 * own detail, the same evidence the decision page shows (computed by the job
 * feature's review model, never here).
 */
function useApprovedEvidence(job: HistoryJob) {
  const approved = job.status === 'APPROVED'
  const pageId = jobRouteId(job)
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    ...jobDetailQueryOptions({ id: pageId, apiJobId: apiRouteParam(pageId) }),
    enabled: approved,
    staleTime: 5 * 60_000,
  })
  const verdict = data ? buildJobReviewModel(data).verdict : null
  return {
    approved,
    verdict,
    isLoading: approved && isLoading,
    // A failed read is not "no verdict": the cell says it did not load.
    isError: approved && isError && !data,
    isRetrying: isFetching,
    retry: () => void refetch(),
  }
}

function VerdictCell({ job }: { job: HistoryJob }) {
  const { approved, verdict, isLoading, isError, isRetrying, retry } =
    useApprovedEvidence(job)
  if (!approved) return <EmptyValue />
  if (isLoading) return <Skeleton className="h-5 w-24" />
  if (isError) return <InlineLoadError onRetry={retry} pending={isRetrying} />
  if (!verdict) return <EmptyValue />
  // An approved calibration whose method sets no tolerance and no acceptance
  // criterion: nothing was left unchecked, the certificate states results and
  // U without a conformity statement (ISO/IEC 17025 §7.8.6 only when asked).
  if (verdict.level === 'nao_avaliado') {
    return (
      <StatusBadge
        tone="neutral"
        description={t`O método não define tolerância nem critério de aceitação: o certificado traz os resultados e a incerteza, sem declarar conformidade.`}
      >
        {t`Sem declaração de conformidade`}
      </StatusBadge>
    )
  }
  const presentation = VERDICT_PRESENTATION[verdict.level]
  return (
    <StatusBadge
      tone={presentation.tone}
      description={presentation.description}
    >
      {presentation.label}
    </StatusBadge>
  )
}

function UncertaintyCell({ job }: { job: HistoryJob }) {
  const { approved, verdict, isLoading, isError, isRetrying, retry } =
    useApprovedEvidence(job)
  if (!approved) return <EmptyValue />
  if (isLoading) return <Skeleton className="ms-auto h-4 w-16" />
  if (isError) return <InlineLoadError onRetry={retry} pending={isRetrying} />
  if (!verdict?.expandedUncertainty) return <EmptyValue />
  return (
    <span className="tabular-nums">
      {verdict.expandedUncertainty}
      {verdict.coverageFactor ? (
        <span className="ms-1.5 text-muted-foreground">
          {verdict.coverageFactor}
        </span>
      ) : null}
    </span>
  )
}

/** Opens the signed PDF in a new tab (the same request the job page makes). */
export function CertificateDownloadButton({
  job,
  label,
}: {
  job: { id: number; jobId: string; certificateName: string | null }
  label?: string
}) {
  const [pending, setPending] = useState(false)
  const name = job.certificateName ?? job.jobId
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={pending}
      aria-label={t`Baixar certificado ${name}`}
      onClick={async (event) => {
        // The row opens the calibration; the button only downloads.
        event.stopPropagation()
        setPending(true)
        try {
          window.open(await getJobCertificateDownloadUrl(job.id), '_blank')
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : t`Erro ao baixar certificado`,
          )
        } finally {
          setPending(false)
        }
      }}
    >
      <FileDownIcon />
      {label ?? 'PDF'}
    </Button>
  )
}

const columns: ColumnDef<HistoryJob>[] = [
  {
    accessorKey: 'jobId',
    header: () => t`Calibração`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: jobRouteId(row.original) }}
        tabIndex={-1}
        className="font-medium font-mono tabular-nums hover:underline"
      >
        {row.original.jobId}
      </Link>
    ),
  },
  {
    id: 'date',
    header: () => t`Data`,
    cell: ({ row }) => (
      <span className="tabular-nums">{jobDate(row.original)}</span>
    ),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => <JobStatusBadge status={row.original.status} />,
  },
  {
    id: 'verdict',
    header: () => t`Veredito`,
    cell: ({ row }) => <VerdictCell job={row.original} />,
  },
  {
    id: 'uncertainty',
    header: () => t`U (expandida)`,
    meta: { align: 'end' },
    cell: ({ row }) => <UncertaintyCell job={row.original} />,
  },
  {
    id: 'certificate',
    header: () => t`Certificado`,
    meta: { align: 'end' },
    cell: ({ row }) =>
      row.original.status === 'APPROVED' ? (
        <CertificateDownloadButton job={row.original} />
      ) : (
        <EmptyValue />
      ),
  },
]

/**
 * The instrument's calibration history (spec §4 "calibrations"): every
 * calibration, newest first, with the verdict, the expanded uncertainty and
 * the certificate of the approved ones.
 */
export function AssetCalibrationHistory({
  jobs,
  total,
  page,
  onPageChange,
  isLoading,
  error,
}: {
  jobs: HistoryJob[]
  total: number
  page: number
  onPageChange: (page: number) => void
  isLoading: boolean
  error: Error | null
}) {
  const navigate = useNavigate()
  return (
    <DataTable
      columns={columns}
      data={jobs}
      isLoading={isLoading}
      itemName={t`calibrações`}
      label={t`Calibrações do instrumento`}
      loadingRows={3}
      onRowClick={(job) =>
        void navigate({
          to: '/dashboard/jobs/$id',
          params: { id: jobRouteId(job) },
        })
      }
      pagination={
        total > ASSET_HISTORY_LIMIT
          ? {
              page,
              limit: ASSET_HISTORY_LIMIT,
              total,
              totalPages: Math.ceil(total / ASSET_HISTORY_LIMIT),
            }
          : undefined
      }
      onPageChange={onPageChange}
      error={
        error ? (
          <EmptyState
            size="sm"
            icon={CalibrationIcon}
            title={t`Não foi possível carregar as calibrações`}
            description={error.message}
          />
        ) : undefined
      }
      empty={
        <EmptyState
          size="sm"
          icon={CalibrationIcon}
          title={t`Nenhuma calibração ainda`}
          description={t`As calibrações deste instrumento aparecem aqui, com o veredito e o certificado.`}
        />
      }
    />
  )
}
