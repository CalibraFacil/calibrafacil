import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { ServiceOrderIcon } from '@calibra-facil/ui/metrology-icons'
import type { Stage } from '@calibra-facil/ui/stage-tracker'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'
import { SERVICE_ORDER_STATUS } from '@calibra-facil/shared'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import type { ListPeek } from '@/components/list/use-list-peek'
import { usePeekCan } from '@/components/list/peek-access'
import {
  buildServiceOrderWorkflowStages,
  serviceOrderEventLabel,
} from '@/features/service-orders/detail-model'
import { serviceOrderPeekNextStep } from '@/features/service-orders/peek-model'
import { serviceOrderDetailQueryOptions } from '@/features/service-orders/queries'
import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'
import type {
  ServiceOrderDetail,
  ServiceOrderListItem,
} from '@/features/service-orders/types'

type StageInput = Parameters<typeof buildServiceOrderWorkflowStages>[0]

/**
 * The order's stages for the peek tracker: intake (always done once the order
 * exists), then the detail page's workflow stages (evaluation, quote,
 * execution, delivery). A stage the order never needed reads as passed.
 */
function serviceOrderPeekStages(order: StageInput): Stage[] {
  if (order.status === 'canceled') return []
  const stages: Stage[] = [{ id: 'intake', label: t`Entrada`, state: 'done' }]
  for (const stage of buildServiceOrderWorkflowStages(order)) {
    stages.push({
      id: stage.value,
      label: stage.label,
      state:
        stage.state === 'done' || stage.state === 'skipped'
          ? 'done'
          : stage.state === 'current'
            ? 'current'
            : 'todo',
      detail: stage.hint,
    })
  }
  return stages
}

function serviceOrderPeekEvents(
  events: ServiceOrderDetail['events'],
): TimelineEvent[] {
  return [...events]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .map((event) => ({
      id: String(event.id),
      type: event.eventType.includes('document') ? 'document' : 'status',
      title: serviceOrderEventLabel(event.eventType),
      actor:
        event.actorName ??
        (event.actorType === 'system'
          ? t`Sistema`
          : event.actorType === 'portal_user'
            ? t`Cliente no portal`
            : undefined),
      at: event.createdAt,
    }))
}

/**
 * The peek of a service order: status, stage tracker, the next step as a link
 * to the order (where the stage's form is), the instrument's intake fields,
 * the customer and the last events.
 */
export function ServiceOrderPeek({
  peek,
  publicId,
  row,
}: {
  peek: ListPeek['peekProps']
  publicId: string | null
  row?: ServiceOrderListItem
}) {
  const { data: order, error } = useQuery({
    ...serviceOrderDetailQueryOptions(publicId ?? ''),
    enabled: publicId !== null,
  })
  const status = SERVICE_ORDER_STATUS.parse(order?.status ?? row?.status)
  const can = usePeekCan()
  const next = order ? serviceOrderPeekNextStep(order, can) : undefined
  const value = order
    ? (order.quotes[0]?.totalCents ?? 0)
    : row
      ? row.totalApprovedCents || row.totalQuotedCents
      : 0

  const relations: PeekRelation[] = []
  if (order) {
    relations.push({
      id: 'customer',
      label: t`Cliente`,
      value: order.customerName,
      render: (
        <Link
          to="/dashboard/clients/$id"
          params={{
            id: clientRouteId({
              name: order.customerName,
              taxId: order.customerTaxId,
            }),
          }}
        />
      ),
    })
    if (order.assetTag) {
      relations.push({
        id: 'asset',
        label: t`Instrumento`,
        value: order.assetName,
        render: (
          <Link
            to="/dashboard/assets/$id"
            params={{ id: assetRouteId({ tag: order.assetTag }) }}
          />
        ),
      })
    }
    if (order.unitName) {
      relations.push({
        id: 'unit',
        label: t({ message: 'Unidade', context: 'organization unit' }),
        value: order.unitName,
      })
    }
  }

  return (
    <RecordPeek
      peek={peek}
      title={
        <span className="font-mono tabular-nums">
          {order?.serviceOrderNumber ?? row?.serviceOrderNumber ?? ''}
        </span>
      }
      icon={<ServiceOrderIcon />}
      status={status ? <ServiceOrderStatusBadge status={status} /> : undefined}
      subtitle={order?.customerName ?? row?.customerName}
      isLoading={!order && !error}
      error={error}
      stages={order ? serviceOrderPeekStages(order) : undefined}
      stagesLabel={t`Etapas da OS`}
      next={
        next
          ? {
              sentence: next.sentence,
              blockedReason: next.blockedReason,
              action:
                next.actionLabel && publicId
                  ? {
                      label: next.actionLabel,
                      render: (
                        <Link
                          to="/dashboard/service-orders/$publicId"
                          params={{ publicId }}
                        />
                      ),
                    }
                  : undefined,
            }
          : undefined
      }
      fieldsLabel={t`Dados da OS`}
      fields={
        order
          ? [
              { id: 'asset', label: t`Instrumento`, value: order.assetName },
              {
                id: 'defect',
                label: t`Defeito relatado`,
                value: order.claimedDefect,
                multiline: true,
              },
              {
                id: 'tag',
                label: t`Tag`,
                value: order.assetTag,
                mono: true,
                short: true,
              },
              {
                id: 'serial',
                label: t`Nº de série`,
                value: order.assetSerialNumber,
                mono: true,
                short: true,
              },
              {
                id: 'opened',
                label: t`Aberta em`,
                value: formatInstant(order.openedAt, 'date'),
                short: true,
              },
              {
                id: 'value',
                label: t`Valor`,
                value: value > 0 ? formatMoney(value, order.currency) : null,
                short: true,
              },
            ]
          : undefined
      }
      relations={relations}
      events={order ? serviceOrderPeekEvents(order.events) : []}
    />
  )
}
