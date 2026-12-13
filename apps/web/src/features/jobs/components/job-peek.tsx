import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { usePeekCan } from '@/components/list/peek-access'
import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import { apiRouteParam } from '@/lib/route-identifiers'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { jobDetailQueryOptions } from '@/features/jobs/queries'
import {
  jobNextStep,
  jobPeekEvents,
  jobStages,
} from '@/features/jobs/peek-model'
import type { Job } from '@/features/jobs/types'

/** The detail query a job's peek reads (also what a row hover prefetches). */
export function jobPeekQueryOptions(id: string) {
  return jobDetailQueryOptions({ id, apiJobId: apiRouteParam(id) })
}

/**
 * The peek of a calibration: status, stage tracker, the instrument's fields,
 * customer and instrument links, the last events and the next command as a
 * link (execute or the record). `row` fills the header while the detail loads.
 */
export function JobPeek({
  peek,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  id: string | null
  row?: Job
}) {
  const { data: job, error } = useQuery({
    ...jobPeekQueryOptions(id ?? ''),
    enabled: id !== null,
  })
  const routeId = id ?? ''
  const title = job?.jobId ?? row?.jobId ?? id ?? ''
  const status = job?.status ?? row?.status
  const can = usePeekCan()
  const next = job ? jobNextStep(job, can) : undefined

  const relations: PeekRelation[] = []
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

  return (
    <RecordPeek
      peek={peek}
      title={<span className="font-mono tabular-nums">{title}</span>}
      icon={<CalibrationIcon />}
      status={status ? <JobStatusBadge status={status} /> : undefined}
      subtitle={job?.customerName ?? row?.customerName ?? undefined}
      isLoading={!job && !error}
      error={error}
      stages={job ? jobStages(job) : undefined}
      stagesLabel={t`Etapas da calibração`}
      next={
        next
          ? {
              sentence: next.sentence,
              blockedReason: next.blockedReason,
              action: next.action
                ? {
                    label: next.action.label,
                    object: job?.jobId,
                    render:
                      next.action.target === 'execute' ? (
                        <Link
                          to="/dashboard/jobs/$id/execute"
                          params={{ id: routeId }}
                        />
                      ) : (
                        <Link
                          to="/dashboard/jobs/$id"
                          params={{ id: routeId }}
                        />
                      ),
                  }
                : undefined,
            }
          : undefined
      }
      fieldsLabel={t`Dados da calibração`}
      fields={
        job
          ? [
              { id: 'asset', label: t`Instrumento`, value: job.assetName },
              { id: 'service', label: t`Serviço`, value: job.serviceName },
              {
                id: 'method',
                label: t`Método`,
                value: methodRevisionText(
                  job.methodSnapshot.methodName,
                  job.methodSnapshot.methodVersion,
                ),
              },
              {
                id: 'technician',
                label: t`Técnico`,
                value: job.technicianName,
              },
              {
                id: 'tag',
                label: t`Tag`,
                value: job.assetTag,
                mono: true,
                short: true,
              },
              {
                id: 'serial',
                label: t`Nº de série`,
                value: job.assetSerialNumber,
                mono: true,
                short: true,
              },
              {
                id: 'due',
                label: t`Prazo`,
                value: job.dueDate
                  ? formatCalendarDate(job.dueDate, 'date')
                  : null,
                tone: job.isOverdue ? 'critical' : undefined,
                short: true,
              },
              {
                id: 'performed',
                label: t`Executada em`,
                value: job.performedAt
                  ? formatInstant(job.performedAt, 'date')
                  : null,
                short: true,
              },
            ]
          : undefined
      }
      relations={relations}
      events={job ? jobPeekEvents(job) : []}
    />
  )
}

function methodRevisionText(
  methodName: string,
  methodVersion: string | number,
) {
  return t`${methodName} rev. ${methodVersion}`
}
