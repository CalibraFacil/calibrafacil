import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { CERTIFICATE_LIFECYCLE_STATUS } from '@calibra-facil/schemas'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import { CertificateReleaseSlot } from '@/features/certificates/components/release-slot'
import { jobPeekQueryOptions } from '@/features/jobs/components/job-peek'
import {
  certificateLifecycleOf,
  jobRecordEvents,
} from '@/features/jobs/detail-model/record'

import { certificateTitleOf, type CertificateRow } from './columns'
import { STATUS_HELP } from '@/lib/status-help'

/**
 * The peek of a certificate (spec §3.5): its number and lifecycle, what it
 * certifies (instrument, customer, method revision, approver, dates), the
 * release to the customer and the last events. The documents and the
 * lifecycle commands (rectify, withdraw) are on the record ("Abrir").
 */
export function CertificatePeek({
  peek,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  id: string | null
  row?: CertificateRow
}) {
  const { data: job, error } = useQuery({
    ...jobPeekQueryOptions(id ?? ''),
    enabled: id !== null,
  })
  const number = job?.jobId ?? row?.jobId ?? id ?? ''
  const title = job
    ? certificateTitleOf(job)
    : row
      ? certificateTitleOf(row)
      : null
  const lifecycle = job ? certificateLifecycleOf(job) : null
  const methodName = job?.methodSnapshot.methodName ?? ''
  const methodVersion = job?.methodSnapshot.methodVersion ?? ''
  const amendmentNumber = job?.amendmentNumber || 1

  const relations: PeekRelation[] = []
  if (job) {
    relations.push({
      id: 'job',
      label: t`Calibração`,
      value: <span className="font-mono tabular-nums">{job.jobId}</span>,
      render: <Link to="/dashboard/jobs/$id" params={{ id: id ?? '' }} />,
    })
  }
  if (job?.assetTag) {
    relations.push({
      id: 'asset',
      label: t`Instrumento`,
      value: job.assetName ?? job.assetTag,
      render: (
        <Link
          to="/dashboard/assets/$id"
          params={{ id: assetRouteId({ tag: job.assetTag }) }}
        />
      ),
    })
  }
  if (job?.customerName) {
    relations.push({
      id: 'customer',
      label: t`Cliente`,
      value: job.customerName,
      render: (
        <Link
          to="/dashboard/clients/$id"
          params={{
            id: clientRouteId({
              name: job.customerName,
              taxId: job.customerTaxId,
            }),
          }}
        />
      ),
    })
  }

  return (
    <RecordPeek
      peek={peek}
      title={<span className="font-mono tabular-nums">{number}</span>}
      icon={<CalibrationCertificateIcon />}
      status={
        lifecycle ? (
          <StatusBadge
            tone={CERTIFICATE_LIFECYCLE_STATUS.tone(lifecycle)}
            description={STATUS_HELP.certificate[lifecycle]}
          >
            {CERTIFICATE_LIFECYCLE_STATUS.label(lifecycle)}
          </StatusBadge>
        ) : undefined
      }
      subtitle={title ?? undefined}
      openLabel={t`Abrir certificado`}
      isLoading={!job && !error}
      error={error}
      fieldsLabel={t`Dados do certificado`}
      fields={
        job
          ? [
              { id: 'asset', label: t`Instrumento`, value: job.assetName },
              {
                id: 'method',
                label: t`Método`,
                value: t`${methodName} rev. ${methodVersion}`,
              },
              {
                id: 'approver',
                label: t`Aprovado por`,
                value: job.approverName,
              },
              {
                id: 'tag',
                label: t`Patrimônio`,
                value: job.assetTag,
                mono: true,
                short: true,
              },
              {
                id: 'revision',
                label: t({ message: 'Revisão', context: 'revision number' }),
                value: job.supersedesId
                  ? t`Rev. ${amendmentNumber}`
                  : t`Rev. 0`,
                short: true,
              },
              {
                id: 'approved-at',
                label: t`Aprovado em`,
                value: job.approvedAt
                  ? formatInstant(job.approvedAt, 'date')
                  : null,
                short: true,
              },
            ]
          : undefined
      }
      plate={
        job ? (
          <CertificateReleaseSlot
            calibrationJobId={job.id}
            jobStatus={job.status}
            mode="auto"
            active={peek.open}
          />
        ) : undefined
      }
      relations={relations}
      events={job ? jobRecordEvents(job) : []}
    />
  )
}
