import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  BuildingIcon,
  CircleDashedIcon,
  InboxIcon,
  MapPinIcon,
  UserIcon,
  ZapIcon,
} from 'lucide-react'

import { JOB_STATUS } from '@calibra-facil/schemas'
import { SERVICE_ORDER_STATUS } from '@calibra-facil/shared'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'

import { PropertyRow, PropertyRows } from '@/components/record/property-rows'
import {
  RecordTitle,
  type RecordIdentityFact,
} from '@/components/record/record-title'
import { RecordTopBar } from '@/components/record/record-top-bar'
import { RelationRow, RelationSection } from '@/components/record/relation-rows'
import { jobRouteId } from '@/lib/route-identifiers'
import {
  deliveryMethodOptions,
  intakeTypeOptions,
  priorityOptions,
} from '@/features/service-orders/create-dialog/intake-model'
import { formatDate } from '@/features/service-orders/detail-model'
import type { ServiceOrderDetail } from '@/features/service-orders/types'

const IDENTITY_LINK =
  'inline-flex items-center gap-1.5 hover:text-foreground hover:underline'

export function ServiceOrderTopBar({
  order,
  actions,
}: {
  order: Pick<ServiceOrderDetail, 'serviceOrderNumber' | 'status'>
  actions: ReadonlyArray<ActionPanelAction>
}) {
  return (
    <RecordTopBar
      section={{
        label: t`Ordens de serviço`,
        render: <Link to="/dashboard/service-orders" />,
      }}
      code={order.serviceOrderNumber}
      status={{
        glyph: SERVICE_ORDER_STATUS.glyph(order.status),
        tone: SERVICE_ORDER_STATUS.tone(order.status),
        label: SERVICE_ORDER_STATUS.label(order.status),
      }}
      actions={actions}
      actionsLabel={t`Ações da OS`}
    />
  )
}

function labelOf(
  options: ReadonlyArray<{ value: string; label: string }>,
  value: string,
): string | null {
  return options.find((option) => option.value === value)?.label ?? null
}

const NO_ACCESSORIES = /^(sem|nenhum|no|none|sin|aucun)\b/i

function accessoriesSentence(accessories: string | null): string {
  const text = (accessories ?? '').trim().replace(/[.!?…]+$/, '')
  if (text === '' || NO_ACCESSORIES.test(text)) return t`Sem acessórios.`
  return t`Acessórios: ${text}.`
}

function withPeriod(text: string): string {
  const trimmed = text.trim()
  return /[.!?…]$/.test(trimmed) ? trimmed : `${trimmed}.`
}

export function ServiceOrderTitle({ order }: { order: ServiceOrderDetail }) {
  const identity: RecordIdentityFact[] = [
    {
      key: 'customer',
      node: (
        <Link
          to="/dashboard/clients/$id/overview"
          params={{
            id: clientRouteId({
              name: order.customerName,
              taxId: order.customerTaxId,
            }),
          }}
          className={IDENTITY_LINK}
        >
          <BuildingIcon aria-hidden className="size-3.5" />
          {order.customerName}
        </Link>
      ),
    },
  ]
  const assetTag = order.assetTag
  if (assetTag) {
    identity.push({
      key: 'instrument',
      node: (
        <Link
          to="/dashboard/assets/$id"
          params={{ id: assetRouteId({ tag: assetTag }) }}
          className="font-mono text-[0.8125rem] tabular-nums hover:text-foreground hover:underline"
          aria-label={t`Instrumento ${assetTag}`}
        >
          {assetTag}
        </Link>
      ),
    })
  }
  const serialNumber = order.assetSerialNumber
  if (serialNumber) {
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
  const condition = `${withPeriod(order.intakeCondition)} ${accessoriesSentence(order.accessories ?? null)}`
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <RecordTitle
        label={t`Dados da ordem de serviço`}
        title={order.assetName || order.serviceOrderNumber}
        titleMono={!order.assetName}
        identity={identity}
      />
      <dl
        className="grid min-w-0 gap-x-6 gap-y-2 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]"
        data-slot="service-order-narrative"
      >
        <dt className="text-muted-foreground">{t`Defeito relatado`}</dt>
        <dd className="min-w-0 text-pretty break-words text-foreground max-sm:mb-1">
          {order.claimedDefect}
        </dd>
        <dt className="text-muted-foreground">{t`Condição na entrada`}</dt>
        <dd className="min-w-0 text-pretty break-words text-foreground">
          {condition}
        </dd>
      </dl>
    </div>
  )
}

export function ServiceOrderPropertyRows({
  order,
  children,
}: {
  order: ServiceOrderDetail
  children?: ReactNode
}) {
  const openedDay = formatDate(order.openedAt)
  const intake = order.intakeType
    ? labelOf(intakeTypeOptions(), order.intakeType)
    : null
  const delivery = order.deliveryMethod
    ? labelOf(deliveryMethodOptions(), order.deliveryMethod)
    : null
  const priorityLabel = labelOf(priorityOptions(), order.priority)
  const tone = order.priority === 'urgent' ? ('warning' as const) : undefined
  return (
    <PropertyRows>
      <PropertyRow
        icon={<InboxIcon />}
        label={t`Entrada`}
        sub={[intake, delivery?.toLocaleLowerCase()]
          .filter(Boolean)
          .join(' · ')}
      >
        <span className="tabular-nums">{t`Entrada ${openedDay}`}</span>
      </PropertyRow>
      {order.priority === 'normal' ? null : (
        <PropertyRow icon={<ZapIcon />} label={t`Prioridade`} valueTone={tone}>
          {priorityLabel}
        </PropertyRow>
      )}
      <PropertyRow
        icon={<UserIcon />}
        label={t`Técnico responsável`}
        unsetLabel={t`Sem técnico responsável`}
      >
        {order.responsibleTechnicianName}
      </PropertyRow>
      <PropertyRow
        icon={<MapPinIcon />}
        label={t({ message: 'Unidade', context: 'organization unit' })}
        sub={order.isExternalService === true ? t`Serviço no cliente` : null}
      >
        {order.unitName}
      </PropertyRow>
      {children}
    </PropertyRows>
  )
}

export function serviceOrderCalibrationExpected(
  order: Pick<ServiceOrderDetail, 'evaluations' | 'execution'>,
): boolean {
  const evaluation = order.evaluations[0]
  return Boolean(
    order.execution?.calibrationRequiredAfterRepair ||
    evaluation?.calibrationRecommended ||
    evaluation?.recommendedAction === 'calibration_only',
  )
}

export function ServiceOrderCalibrations({
  order,
}: {
  order: ServiceOrderDetail
}) {
  const calibrations = order.calibrations ?? []
  const expected = serviceOrderCalibrationExpected(order)
  if (calibrations.length === 0 && !expected) return null
  const done = calibrations.filter(
    (job) => job.status === 'APPROVED' || job.status === 'SUPERSEDED',
  ).length
  const total = Math.max(calibrations.length, expected ? 1 : 0)
  return (
    <RelationSection
      title={t`Calibrações desta OS`}
      count={t`${done} de ${total}`}
    >
      {calibrations.length === 0 ? (
        <RelationRow
          icon={<CircleDashedIcon />}
          title={t`Calibração`}
          meta={
            order.status === 'awaiting_calibration'
              ? t`a abrir`
              : t`abre quando o serviço terminar`
          }
        />
      ) : (
        calibrations.map((job) => {
          const approvedDay = job.approvedAt
            ? formatInstant(new Date(job.approvedAt), 'date')
            : null
          return (
            <RelationRow
              key={job.id}
              icon={
                <StatusGlyph
                  glyph={JOB_STATUS.glyph(job.status)}
                  tone={JOB_STATUS.tone(job.status)}
                  label={JOB_STATUS.label(job.status)}
                />
              }
              title={
                <Link
                  to="/dashboard/jobs/$id"
                  params={{ id: jobRouteId(job) }}
                  className="font-mono text-[0.8125rem] tabular-nums hover:underline"
                >
                  {job.jobId}
                </Link>
              }
              meta={
                [job.serviceName, JOB_STATUS.label(job.status).toLowerCase()]
                  .filter(Boolean)
                  .join(' · ') || null
              }
              trailing={
                <span className="text-muted-foreground text-xs tabular-nums">
                  {approvedDay
                    ? t`aprovada em ${approvedDay}`
                    : (job.technicianName ?? '')}
                </span>
              }
            />
          )
        })
      )}
    </RelationSection>
  )
}
