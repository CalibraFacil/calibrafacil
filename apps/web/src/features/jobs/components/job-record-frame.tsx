import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { BuildingIcon } from 'lucide-react'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { FINANCIAL_STATUS } from '@calibra-facil/shared'
import {
  calendarDateKey,
  labCalendarDayKey,
} from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
  methodRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { Badge } from '@calibra-facil/ui/badge'

import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { jobDueSignal } from '../due-signal'
import { toFinancialStatus } from '../job-detail-guards'
import type { JobDetailData } from '../job-detail-types'

const LINK_CLASS = 'text-link hover:underline'

const LOCATION_LABEL = {
  lab: 'Laboratório',
  customer_site: 'No cliente',
  other: 'Outro local',
} as const

/**
 * The calibration's header (direction B): the instrument as the human title,
 * the code muted beside it, the one status badge, and one identity line with
 * the three facts that tell this calibration apart (customer, instrument tag,
 * serial). Everything else is in `JobProperties`, once.
 */
export function JobRecordHeader({
  job,
  status,
  badges,
  actions,
  primaryId,
}: {
  job: JobDetailData
  status: ReactNode
  /** A badge that changes how the record is read ("Fora de tolerância (como encontrado)"). */
  badges?: ReactNode
  actions: ReadonlyArray<ActionPanelAction>
  primaryId?: string
}) {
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
          className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
        >
          <BuildingIcon aria-hidden className="size-3.5" />
          {job.customerName}
        </Link>
      ),
    })
  }
  if (job.assetTag || job.assetId) {
    identity.push({
      key: 'instrument',
      node: (
        <Link
          to="/dashboard/assets/$id"
          // The tag is the instrument's route id; a legacy instrument
          // without one still resolves by its number.
          params={{
            id: job.assetTag
              ? assetRouteId({ tag: job.assetTag })
              : String(job.assetId),
          }}
          className="font-mono text-[0.8125rem] tabular-nums hover:text-foreground hover:underline"
          aria-label={`Instrumento ${job.assetTag ?? job.assetName ?? ''}`.trim()}
        >
          {job.assetTag ?? 'Abrir instrumento'}
        </Link>
      ),
    })
  }
  if (job.assetSerialNumber) {
    identity.push({
      key: 'serial',
      node: (
        <span>
          série{' '}
          <span className="font-mono text-[0.8125rem] tabular-nums">
            {job.assetSerialNumber}
          </span>
        </span>
      ),
    })
  }

  return (
    <RecordHeader
      label="Dados da calibração"
      back={{ label: 'Calibrações', render: <Link to="/dashboard/jobs" /> }}
      title={job.assetName ?? job.jobId}
      titleMono={!job.assetName}
      code={job.assetName ? job.jobId : null}
      status={status}
      badges={
        job.supersedesId || badges ? (
          <>
            {job.supersedesId ? (
              <Badge variant="outline">
                Retificação v{job.amendmentNumber || 1}
              </Badge>
            ) : null}
            {badges}
          </>
        ) : undefined
      }
      identity={identity}
      actions={actions}
      actionsLabel="Ações da calibração"
      primaryId={primaryId}
    />
  )
}

/** "entregue no prazo" / "entregue com atraso" for an issued job with a due date. */
function deliveryNote(job: JobDetailData): string | null {
  if (!job.dueDate || !job.approvedAt) return null
  const due = calendarDateKey(new Date(job.dueDate))
  const approved = labCalendarDayKey(new Date(job.approvedAt))
  return approved <= due ? 'entregue no prazo' : 'entregue com atraso'
}

/**
 * The calibration's properties, each fact once (principle 3): the deadline,
 * the technician, the frozen method, the service, the instrument type, where
 * it is calibrated and the billing state. The customer, the instrument tag
 * and the serial are in the header's identity line; the standards and the
 * environment in Rastreabilidade; the approval in the certificate.
 */
export function JobProperties({ job }: { job: JobDetailData }) {
  const signal = jobDueSignal(job)
  const issued = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  const method = job.methodSnapshot
  const location = job.calibrationLocationSnapshot
  const financial = toFinancialStatus(job.financialStatus)

  return (
    <PropertiesList>
      <Property
        label="Prazo"
        detail={
          issued
            ? deliveryNote(job)
            : signal
              ? signal.label.toLowerCase()
              : null
        }
        detailTone={signal?.tone}
        empty="Sem prazo"
      >
        {job.dueDate ? (
          <span className="tabular-nums">
            {formatCalendarDate(job.dueDate)}
          </span>
        ) : null}
      </Property>
      <Property label="Técnico" empty="Sem técnico">
        {job.technicianName}
      </Property>
      <Property
        label="Método"
        detail={
          method.engineVersion ? `Motor GUM ${method.engineVersion}` : null
        }
      >
        {method.methodName ? (
          <Link
            to="/dashboard/methods/$id"
            params={{
              id: methodRouteId({
                name: method.methodName,
                version: method.methodVersion,
              }),
            }}
            className={`${LINK_CLASS} line-clamp-2`}
            title={`${method.methodName}, rev. ${method.methodVersion}`}
          >
            {`${method.methodName}, rev. ${method.methodVersion}`}
          </Link>
        ) : null}
      </Property>
      <Property label="Serviço">{job.serviceName}</Property>
      <Property label="Tipo">{job.assetTypeName}</Property>
      <Property
        label="Local"
        detail={
          location && location.type !== 'lab' ? location.addressText : null
        }
      >
        {location ? LOCATION_LABEL[location.type] : null}
      </Property>
      <Property
        label="Faturamento"
        detail={
          job.invoiceDocumentNumber
            ? job.invoiceDocumentNumber
            : job.invoiceEligibility
              ? 'elegível para cobrança'
              : 'não elegível para cobrança'
        }
      >
        {FINANCIAL_STATUS.label(financial)}
      </Property>
    </PropertiesList>
  )
}
