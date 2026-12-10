import { Link } from '@tanstack/react-router'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import type { FinancialStatus } from '@calibra-facil/shared'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import {
  AuditTimeline,
  buildJobTimelineEvents,
} from '@/components/audit-timeline'
import { formatDateTime } from '@/features/jobs/detail-model'
import { FinancialStatusBadge } from './financial-status-badge'
import { jobDueSignal } from '../due-signal'
import type { JobDetailData } from '../job-detail-types'

const LINK_CLASS =
  'rounded-sm font-medium underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'

/**
 * The right rail of an open job: who, what, when and the money, then the
 * job's history. Identifiers in mono; an empty value reads "—".
 */
export function JobDetailsRail({
  job,
  financialStatus,
}: {
  job: JobDetailData
  financialStatus: FinancialStatus
}) {
  const signal = jobDueSignal(job)
  const method = job.methodSnapshot.methodName
    ? `${job.methodSnapshot.methodName}${job.methodSnapshot.methodVersion ? ` v${job.methodSnapshot.methodVersion}` : ''}`
    : null

  return (
    <>
      <DetailsSection title="Detalhes">
        <DetailsList>
          <DetailsItem label="Cliente">
            {job.customerName ? (
              <Link
                to="/dashboard/clients/$id/overview"
                params={{ id: String(job.customerId) }}
                className={LINK_CLASS}
              >
                {job.customerName}
              </Link>
            ) : null}
          </DetailsItem>
          <DetailsItem label="Instrumento">
            {job.assetName ? (
              <Link
                to="/dashboard/assets/$id"
                // The tag is the asset's route id everywhere else; a legacy
                // asset without one still resolves by its number.
                params={{
                  id: job.assetTag
                    ? assetRouteId({ tag: job.assetTag })
                    : String(job.assetId),
                }}
                className={LINK_CLASS}
              >
                {job.assetName}
              </Link>
            ) : null}
          </DetailsItem>
          <DetailsItem label="Tag" mono>
            {job.assetTag}
          </DetailsItem>
          <DetailsItem label="Nº de série" mono>
            {job.assetSerialNumber}
          </DetailsItem>
          <DetailsItem label="Serviço">{job.serviceName}</DetailsItem>
          <DetailsItem label="Método">{method}</DetailsItem>
          <DetailsItem label="Técnico">
            {job.technicianName ?? (
              <span className={STATUS_TONE.warning.text}>Sem técnico</span>
            )}
          </DetailsItem>
          <DetailsItem label="Prazo">
            {job.dueDate ? (
              <span className="flex flex-col">
                <span className="tabular-nums">
                  {formatCalendarDate(job.dueDate, 'date')}
                </span>
                {signal ? (
                  <span
                    className={cn(
                      'text-xs',
                      signal.tone === 'neutral'
                        ? 'text-muted-foreground'
                        : cn('font-medium', STATUS_TONE[signal.tone].text),
                    )}
                  >
                    {signal.label}
                  </span>
                ) : null}
              </span>
            ) : null}
          </DetailsItem>
          <DetailsItem label="Executada em" mono>
            {job.performedAt ? formatDateTime(job.performedAt) : null}
          </DetailsItem>
          <DetailsItem label="Financeiro">
            <span className="flex flex-col items-start gap-1">
              <FinancialStatusBadge status={financialStatus} />
              <span className="text-muted-foreground text-xs">
                {job.invoiceDocumentNumber
                  ? job.invoiceDocumentNumber
                  : job.invoiceEligibility
                    ? 'Elegível para cobrança'
                    : 'Não elegível para cobrança'}
              </span>
            </span>
          </DetailsItem>
        </DetailsList>
      </DetailsSection>

      <DetailsSection title="Histórico">
        <div className="rounded-xl border bg-card p-4 shadow-xs/5 not-dark:bg-clip-padding">
          <AuditTimeline
            events={buildJobTimelineEvents(job)}
            showCard={false}
          />
          <p className="mt-3 border-t pt-3 text-muted-foreground text-xs tabular-nums">
            Criada {formatDateTime(job.createdAt)} · atualizada{' '}
            {formatDateTime(job.updatedAt)}
          </p>
        </div>
      </DetailsSection>
    </>
  )
}
