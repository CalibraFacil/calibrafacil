import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { BuildingIcon } from 'lucide-react'

import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'

import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { formatDate } from '@/features/service-orders/detail-model'
import type { ServiceOrderDetail } from '@/features/service-orders/types'
import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'

const PRIORITY_LABELS: Record<
  ServiceOrderDetail['priority'],
  MessageDescriptor
> = {
  normal: msg`Normal`,
  urgent: msg`Urgente`,
  contract: msg`Contrato`,
  warranty: msg`Garantia`,
}

export function ServiceOrderRecordHeader({
  order,
  actions,
}: {
  order: ServiceOrderDetail
  actions: ReadonlyArray<ActionPanelAction>
}) {
  const identity: Array<{ key: string; node: ReactNode }> = [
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
          className="inline-flex items-center gap-1.5 hover:text-foreground hover:underline"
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
          {order.assetTag}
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

  return (
    <RecordHeader
      label={t`Dados da ordem de serviço`}
      back={{
        label: t`Ordens de serviço`,
        render: <Link to="/dashboard/service-orders" />,
      }}
      title={order.assetName || order.serviceOrderNumber}
      titleMono={!order.assetName}
      code={order.assetName ? order.serviceOrderNumber : null}
      status={<ServiceOrderStatusBadge status={order.status} />}
      identity={identity}
      actions={actions}
      actionsLabel={t`Ações da OS`}
    />
  )
}

export function ServiceOrderProperties({
  order,
  children,
}: {
  order: ServiceOrderDetail
  children?: ReactNode
}) {
  return (
    <PropertiesList>
      <Property label={t`Entrada`}>
        <span className="tabular-nums">{formatDate(order.openedAt)}</span>
      </Property>
      <Property label={t`Defeito relatado`}>{order.claimedDefect}</Property>
      <Property label={t`Condição`}>{order.intakeCondition}</Property>
      <Property label={t`Acessórios`}>{order.accessories}</Property>
      <Property label={t`Prioridade`}>
        {i18n._(PRIORITY_LABELS[order.priority])}
      </Property>
      <Property label={t`Local`}>
        {order.isExternalService === true ? t`No cliente` : null}
      </Property>
      <Property label={t({ message: 'Unidade', context: 'organization unit' })}>
        {order.unitName}
      </Property>
      <Property label={t`Tipo`}>{order.assetSnapshot?.assetType}</Property>
      {children}
    </PropertiesList>
  )
}
