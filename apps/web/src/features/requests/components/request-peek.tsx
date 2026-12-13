import { plural, t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'

import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { usePeekCan } from '@/components/list/peek-access'
import { RecordPeek, type PeekRelation } from '@/components/list/record-peek'
import { jobRouteId } from '@/lib/route-identifiers'
import type { ListPeek } from '@/components/list/use-list-peek'
import { calibrationRequestDetailQueryOptions } from '@/features/requests/queries'
import {
  requestNextStep,
  requestPeekEvents,
  requestStages,
} from '@/features/requests/peek-model'
import type { CalibrationRequestListItem } from '@/features/requests/types'
import { STATUS_HELP } from '@/lib/status-help'

/** Instruments listed in the peek before "e mais N" (the page lists them all). */
const PEEK_ITEMS = 4

/**
 * The peek of a calibration request: status, stage tracker, the next decision
 * as a link to the request, the customer's ask, its instruments and the last
 * events.
 */
export function RequestPeek({
  peek,
  organizationId,
  id,
  row,
}: {
  peek: ListPeek['peekProps']
  organizationId: string | null
  id: string | null
  row?: CalibrationRequestListItem
}) {
  const { data: request, error } = useQuery({
    ...calibrationRequestDetailQueryOptions(organizationId ?? '', id ?? ''),
    enabled: id !== null && organizationId !== null,
  })
  const status = request?.status ?? row?.status
  const can = usePeekCan()
  const next = request ? requestNextStep(request, can) : undefined

  const relations: PeekRelation[] = []
  for (const item of request?.items.slice(0, PEEK_ITEMS) ?? []) {
    relations.push({
      id: `item-${item.id}`,
      label: item.convertedJobCode ?? t`Instrumento`,
      value: `${item.assetName} · ${item.assetTag}`,
      render: item.convertedJobCode ? (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: jobRouteId({ jobId: item.convertedJobCode }) }}
        />
      ) : (
        <Link
          to="/dashboard/assets/$id"
          params={{ id: assetRouteId({ tag: item.assetTag }) }}
        />
      ),
    })
  }
  const hiddenItems = (request?.items.length ?? 0) - PEEK_ITEMS
  if (hiddenItems > 0) {
    relations.push({
      id: 'more-items',
      label: '',
      value: plural(hiddenItems, {
        0: 'e mais 0 instrumentos',
        one: 'e mais # instrumento',
        other: 'e mais # instrumentos',
      }),
    })
  }

  return (
    <RecordPeek
      peek={peek}
      title={
        <span className="font-mono tabular-nums">#{id ?? row?.id ?? ''}</span>
      }
      icon={<CalibrationRequestIcon />}
      status={
        status ? (
          <StatusBadge
            tone={CALIBRATION_REQUEST_STATUS.tone(status)}
            description={STATUS_HELP.calibrationRequest[status]}
          >
            {CALIBRATION_REQUEST_STATUS.label(status)}
          </StatusBadge>
        ) : undefined
      }
      subtitle={request?.customerName ?? row?.customerName}
      isLoading={!request && !error}
      error={error}
      stages={request ? requestStages(request) : undefined}
      stagesLabel={t`Etapas da solicitação`}
      next={
        next
          ? {
              sentence: next.sentence,
              blockedReason: next.blockedReason,
              action:
                next.actionLabel && id
                  ? {
                      label: next.actionLabel,
                      render: (
                        <Link to="/dashboard/requests/$id" params={{ id }} />
                      ),
                    }
                  : undefined,
            }
          : undefined
      }
      fieldsLabel={t`Dados da solicitação`}
      fields={
        request
          ? [
              {
                id: 'customer',
                label: t`Cliente`,
                value: request.customerName,
              },
              {
                id: 'submitted-by',
                label: t`Enviada por`,
                value: request.submittedByName,
              },
              ...(request.observations
                ? [
                    {
                      id: 'observations',
                      label: t`Observações`,
                      value: request.observations,
                      multiline: true,
                    },
                  ]
                : []),
              {
                id: 'submitted-at',
                label: t`Enviada em`,
                value: formatInstant(request.submittedAt, 'date'),
                short: true,
              },
              {
                id: 'due',
                label: t`Prazo pedido`,
                value: request.requestedDueDate
                  ? formatCalendarDate(request.requestedDueDate, 'date')
                  : null,
                short: true,
              },
              {
                id: 'items',
                label: t`Instrumentos`,
                value: String(request.items.length),
                short: true,
              },
            ]
          : undefined
      }
      relations={relations}
      events={request ? requestPeekEvents(request) : []}
    />
  )
}
