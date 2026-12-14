import { useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  BookOpenIcon,
  BuildingIcon,
  CalendarCheckIcon,
  CalendarIcon,
  CalendarXIcon,
  ListChecksIcon,
  MapPinIcon,
  ReceiptTextIcon,
  UserCheckIcon,
  UserIcon,
} from 'lucide-react'
import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { FINANCIAL_STATUS } from '@calibra-facil/shared'
import {
  calendarDateKey,
  labCalendarDayKey,
} from '@calibra-facil/shared/calendar-date'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
  methodRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { Badge } from '@calibra-facil/ui/badge'

import {
  PickerPropertyRow,
  PropertyRow,
  PropertyRows,
} from '@/components/record/property-rows'
import { RecordTitle } from '@/components/record/record-title'
import { RecordTopBar } from '@/components/record/record-top-bar'
import { readRecordQueuePosition } from '@/lib/record-queue'
import { jobDueSignal } from '../due-signal'
import { JOB_RECORD_QUEUE } from '../record-queue-kind'
import { toFinancialStatus } from '../job-detail-guards'
import type { JobDetailData } from '../job-detail-types'
import { useJobTechniciansData } from '../queries'

const LINK_CLASS = 'text-link hover:underline'

export const JOB_SHORTCUT = {
  technician: 'record.job.technician',
} as const

const LOCATION_LABEL = {
  lab: msg`Laboratório`,
  customer_site: msg`No cliente`,
  other: msg`Outro local`,
} as const

export function JobRecordTopBar({
  job,
  routeId,
  actions,
  primaryId,
}: {
  job: Pick<JobDetailData, 'jobId' | 'status'>
  routeId: string
  actions: ReadonlyArray<ActionPanelAction>
  primaryId?: string
}) {
  const navigate = useNavigate()
  const queue = readRecordQueuePosition(JOB_RECORD_QUEUE, routeId)
  return (
    <RecordTopBar
      section={{ label: t`Calibrações`, render: <Link to="/dashboard/jobs" /> }}
      code={job.jobId}
      status={{
        glyph: JOB_STATUS.glyph(job.status),
        tone: JOB_STATUS.tone(job.status),
        label: JOB_STATUS.label(job.status),
      }}
      queue={queue}
      onQueueNavigate={(id) =>
        void navigate({ to: '/dashboard/jobs/$id', params: { id } })
      }
      actions={actions}
      actionsLabel={t`Ações da calibração`}
      primaryId={primaryId}
    />
  )
}

export function JobRecordTitle({
  job,
  badges,
}: {
  job: JobDetailData
  badges?: ReactNode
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
    <RecordTitle
      label={t`Dados da calibração`}
      title={job.assetName ?? job.jobId}
      titleMono={!job.assetName}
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
    />
  )
}

function delivery(job: JobDetailData): { label: string; late: boolean } | null {
  if (!job.dueDate || !job.approvedAt) return null
  const due = calendarDateKey(new Date(job.dueDate))
  const approved = labCalendarDayKey(new Date(job.approvedAt))
  return approved <= due
    ? { label: t`Entregue no prazo`, late: false }
    : { label: t`Entregue com atraso`, late: true }
}

function shortDay(at: string): string {
  return formatInstant(new Date(at), 'date')
}

export type JobTechnicianEdit = {
  disabledReason?: string
  onAssign: (technicianId: string) => void
}

function TechnicianRow({
  job,
  edit,
}: {
  job: JobDetailData
  edit: JobTechnicianEdit | null
}) {
  const [open, setOpen] = useState(false)
  const { data } = useJobTechniciansData({ enabled: open && edit !== null })
  const performedAt = job.performedAt
  const day = performedAt ? shortDay(performedAt) : null
  const sub = day ? t`Executou em ${day}` : null
  if (!edit) {
    return (
      <PropertyRow
        icon={<UserIcon />}
        label={t`Técnico`}
        sub={sub}
        unsetLabel={t`Sem técnico`}
      >
        {job.technicianName}
      </PropertyRow>
    )
  }
  return (
    <PickerPropertyRow
      icon={<UserIcon />}
      label={t`Técnico`}
      value={job.technicianId ?? null}
      sub={sub}
      unsetLabel={t`Atribuir técnico`}
      options={(data?.data ?? []).map((technician) => ({
        value: technician.id,
        label: technician.name,
        detail: technician.email,
        keywords: [technician.email],
      }))}
      searchPlaceholder={t`Buscar técnico…`}
      shortcut={{
        id: JOB_SHORTCUT.technician,
        key: 'a',
        label: job.technicianName ? t`Trocar técnico` : t`Atribuir técnico`,
      }}
      disabledReason={edit.disabledReason}
      footer={t`Só aparecem técnicos com competência válida para o serviço.`}
      open={open}
      onOpenChange={setOpen}
      onSelect={edit.onAssign}
    >
      {job.technicianName}
    </PickerPropertyRow>
  )
}

export function JobProperties({
  job,
  technician = null,
}: {
  job: JobDetailData
  technician?: JobTechnicianEdit | null
}) {
  const signal = jobDueSignal(job)
  const issued = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  const method = job.methodSnapshot
  const location = job.calibrationLocationSnapshot
  const financial = toFinancialStatus(job.financialStatus)
  const engineVersion = method.engineVersion
  const methodName = method.methodName
  const methodVersion = method.methodVersion
  const methodRevision = t`${methodName}, rev. ${methodVersion}`
  const delivered = issued ? delivery(job) : null
  const approvedDay = job.approvedAt ? shortDay(job.approvedAt) : null
  const dueTone = issued
    ? delivered?.late
      ? 'warning'
      : 'ok'
    : signal?.tone === 'critical'
      ? 'critical'
      : undefined
  const dueIcon =
    dueTone === 'critical' ? (
      <CalendarXIcon />
    ) : issued ? (
      <CalendarCheckIcon />
    ) : (
      <CalendarIcon />
    )

  return (
    <PropertyRows>
      <PropertyRow
        icon={dueIcon}
        label={t`Prazo`}
        valueTone={dueTone}
        sub={issued ? delivered?.label : signal ? signal.label : null}
        subTone={issued ? undefined : signal?.tone}
        unsetLabel={t`Sem prazo`}
      >
        {job.dueDate ? (
          <span className="tabular-nums">
            {formatCalendarDate(job.dueDate)}
          </span>
        ) : null}
      </PropertyRow>
      <TechnicianRow job={job} edit={issued ? null : technician} />
      {job.approverName && approvedDay ? (
        <PropertyRow
          icon={<UserCheckIcon />}
          label={t`Aprovação`}
          sub={
            job.certificateSigned
              ? t`Aprovou e assinou em ${approvedDay}`
              : t`Aprovou em ${approvedDay}`
          }
        >
          {job.approverName}
        </PropertyRow>
      ) : null}
      <PropertyRow
        icon={<BookOpenIcon />}
        label={t`Método`}
        sub={engineVersion ? t`Motor GUM ${engineVersion}` : null}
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
            className={LINK_CLASS}
            title={methodRevision}
          >
            {methodRevision}
          </Link>
        ) : null}
      </PropertyRow>
      <PropertyRow icon={<ListChecksIcon />} label={t`Serviço`}>
        {job.serviceName}
      </PropertyRow>
      <PropertyRow
        icon={<MapPinIcon />}
        label={t`Local`}
        sub={location && location.type !== 'lab' ? location.addressText : null}
      >
        {location ? i18n._(LOCATION_LABEL[location.type]) : null}
      </PropertyRow>
      <PropertyRow
        icon={<ReceiptTextIcon />}
        label={t`Faturamento`}
        sub={
          job.invoiceDocumentNumber
            ? job.invoiceDocumentNumber
            : job.invoiceEligibility
              ? t`Elegível para cobrança`
              : t`Não elegível para cobrança`
        }
      >
        {FINANCIAL_STATUS.label(financial)}
      </PropertyRow>
    </PropertyRows>
  )
}
