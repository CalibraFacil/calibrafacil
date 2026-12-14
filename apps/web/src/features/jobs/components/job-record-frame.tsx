import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { BuildingIcon } from 'lucide-react'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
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
  lab: msg`Laboratório`,
  customer_site: msg`No cliente`,
  other: msg`Outro local`,
} as const

export function JobRecordHeader({
  job,
  status,
  badges,
  actions,
  primaryId,
}: {
  job: JobDetailData
  status: ReactNode
  badges?: ReactNode
  actions: ReadonlyArray<ActionPanelAction>
  primaryId?: string
}) {
  const identity: Array<{ key: string; node: ReactNode }> = []
  const instrument = job.assetTag ?? job.assetName
  const serialNumber = job.assetSerialNumber
  const version = job.amendmentNumber || 1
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
          params={{
            id: job.assetTag
              ? assetRouteId({ tag: job.assetTag })
              : String(job.assetId),
          }}
          className="font-mono text-[0.8125rem] tabular-nums hover:text-foreground hover:underline"
          aria-label={
            instrument ? t`Instrumento ${instrument}` : t`Instrumento`
          }
        >
          {job.assetTag ?? t`Abrir instrumento`}
        </Link>
      ),
    })
  }
  if (job.assetSerialNumber) {
    identity.push({
      key: 'serial',
      node: (
        <span>
          <Trans>
            série{' '}
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {serialNumber}
            </span>
          </Trans>
        </span>
      ),
    })
  }

  return (
    <RecordHeader
      label={t`Dados da calibração`}
      back={{ label: t`Calibrações`, render: <Link to="/dashboard/jobs" /> }}
      title={job.assetName ?? job.jobId}
      titleMono={!job.assetName}
      code={job.assetName ? job.jobId : null}
      status={status}
      badges={
        job.supersedesId || badges ? (
          <>
            {job.supersedesId ? (
              <Badge variant="outline">
                <Trans>Retificação v{version}</Trans>
              </Badge>
            ) : null}
            {badges}
          </>
        ) : undefined
      }
      identity={identity}
      actions={actions}
      actionsLabel={t`Ações da calibração`}
      primaryId={primaryId}
    />
  )
}

function deliveryNote(job: JobDetailData): string | null {
  if (!job.dueDate || !job.approvedAt) return null
  const due = calendarDateKey(new Date(job.dueDate))
  const approved = labCalendarDayKey(new Date(job.approvedAt))
  return approved <= due ? t`entregue no prazo` : t`entregue com atraso`
}

export function JobProperties({ job }: { job: JobDetailData }) {
  const signal = jobDueSignal(job)
  const issued = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  const method = job.methodSnapshot
  const location = job.calibrationLocationSnapshot
  const financial = toFinancialStatus(job.financialStatus)
  const engineVersion = method.engineVersion
  const methodName = method.methodName
  const methodVersion = method.methodVersion
  const methodRevision = t`${methodName}, rev. ${methodVersion}`

  return (
    <PropertiesList>
      <Property
        label={t`Prazo`}
        detail={
          issued
            ? deliveryNote(job)
            : signal
              ? signal.label.toLowerCase()
              : null
        }
        detailTone={signal?.tone}
        empty={t`Sem prazo`}
      >
        {job.dueDate ? (
          <span className="tabular-nums">
            {formatCalendarDate(job.dueDate)}
          </span>
        ) : null}
      </Property>
      <Property label={t`Técnico`} empty={t`Sem técnico`}>
        {job.technicianName}
      </Property>
      <Property
        label={t`Método`}
        detail={engineVersion ? t`Motor GUM ${engineVersion}` : null}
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
            title={methodRevision}
          >
            {methodRevision}
          </Link>
        ) : null}
      </Property>
      <Property label={t`Serviço`}>{job.serviceName}</Property>
      <Property label={t`Tipo`}>{job.assetTypeName}</Property>
      <Property
        label={t`Local`}
        detail={
          location && location.type !== 'lab' ? location.addressText : null
        }
      >
        {location ? i18n._(LOCATION_LABEL[location.type]) : null}
      </Property>
      <Property
        label={t`Faturamento`}
        detail={
          job.invoiceDocumentNumber
            ? job.invoiceDocumentNumber
            : job.invoiceEligibility
              ? t`elegível para cobrança`
              : t`não elegível para cobrança`
        }
      >
        {FINANCIAL_STATUS.label(financial)}
      </Property>
    </PropertiesList>
  )
}
