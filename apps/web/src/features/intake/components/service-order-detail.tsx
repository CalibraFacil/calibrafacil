import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronRightIcon, WrenchIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { SERVICE_ORDER_STATUS } from '@calibra-facil/shared'
import { formatInstant, formatMoney } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataPlate, DataPlateField } from '@calibra-facil/ui/data-plate'
import {
  CalibrationIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { Timeline } from '@calibra-facil/ui/record-timeline'
import type { Stage } from '@calibra-facil/ui/stage-tracker'
import { toast } from '@calibra-facil/ui/toast-facade'

import { usePeekCan } from '@/components/list/peek-access'
import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { serviceOrderDetailQueryOptions } from '@/features/service-orders/queries'
import {
  buildServiceOrderNextStep,
  buildServiceOrderWorkflowStages,
} from '@/features/service-orders/detail-model'
import {
  buildServiceOrderPrimaryAction,
  SERVICE_ORDER_STAGE_OPEN_LABEL,
  buildServiceOrderTimelineEvents,
} from '@/features/service-orders/record-model'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'

import { intakeKeys } from '../keys'
import { intakeLane, laneOfServiceOrderStatus } from '../lanes'
import {
  DetailError,
  DetailSection,
  DetailSkeleton,
  IntakeDetailHeader,
  LaneMovedNote,
  StageBlock,
} from './detail-parts'

type StageInput = Parameters<typeof buildServiceOrderWorkflowStages>[0]

/**
 * The service-order machine as the SO page's stages: intake (done once the
 * order exists), then evaluation, quote, execution and delivery with the
 * page's own hints. A stage the order never needed reads as passed.
 */
function serviceOrderStages(order: StageInput): Stage[] {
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

/** The sentence under the tracker, from the SO page's own next step. */
function serviceOrderNextSentence(order: StageInput): string {
  const step = buildServiceOrderNextStep(order)
  const description = step.description
  const lowered = step.title.charAt(0).toLowerCase() + step.title.slice(1)
  if (step.tone === 'action') return t`Próximo: ${lowered}. ${description}`
  if (step.tone === 'waiting') return t`Em espera: ${lowered}. ${description}`
  return `${step.title}. ${description}`
}

/**
 * The detail pane of a service order in Entrada: plate, the SO record's
 * stages and its one primary command (`buildServiceOrderPrimaryAction`,
 * the same the SO page's header runs). A command that needs a form
 * (evaluation, quote, delivery) opens the order on that stage, where the form
 * and its commit button live; Entrada never re-implements it. Starting the
 * execution needs no input, so it runs here, server-confirmed.
 */
export function IntakeServiceOrderDetail({
  publicId,
  enabled,
  currentLane,
  onShowLane,
  back,
}: {
  publicId: string
  enabled: boolean
  currentLane: string
  onShowLane: (lane: string) => void
  back?: ReactNode
}) {
  const queryClient = useQueryClient()
  const can = usePeekCan()
  const detail = useQuery({
    ...serviceOrderDetailQueryOptions(publicId),
    enabled,
  })
  const order = detail.data
  const startAvailability = useOperationAvailability(
    'serviceOrders',
    'startExecution',
  )
  const startExecution = useMutation({
    mutationFn: (id: number) =>
      calibraApi.serviceOrders.startExecution({
        params: { id },
        body: { notes: null },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: serviceOrderKeys.detail(publicId),
        }),
        queryClient.invalidateQueries({ queryKey: serviceOrderKeys.all }),
        queryClient.invalidateQueries({ queryKey: intakeKeys.all }),
      ])
      toast.success(t`Execução iniciada`)
    },
    onError: (error) => toast.error(error.message),
  })

  if (detail.error)
    return (
      <DetailError
        back={back}
        title={t`Não foi possível carregar a OS`}
        error={detail.error}
        onRetry={() => void detail.refetch()}
      />
    )
  if (!order) return <DetailSkeleton back={back} />

  const action = buildServiceOrderPrimaryAction(order, can)
  const lane = laneOfServiceOrderStatus(order.status)
  const value = order.quotes[0]?.totalCents ?? 0
  const status = SERVICE_ORDER_STATUS.parse(order.status)
  const orderLink = (
    <Link to="/dashboard/service-orders/$publicId" params={{ publicId }} />
  )
  const disabledReason =
    action.kind === 'none'
      ? undefined
      : (action.disabledReason ??
        (action.kind === 'start-execution' && !startAvailability.available
          ? t`Iniciar a execução precisa da conexão com a nuvem.`
          : undefined))

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <IntakeDetailHeader
        back={back}
        kindLabel={t`Ordem de serviço`}
        openLabel={t`Abrir OS`}
        open={orderLink}
      />
      <DataPlate
        label={t`Dados da OS`}
        variant="plain"
        icon={<ServiceOrderIcon />}
        title={
          <span className="font-mono tabular-nums">
            {order.serviceOrderNumber}
          </span>
        }
        status={
          status ? <ServiceOrderStatusBadge status={status} /> : undefined
        }
        columns={3}
      >
        <DataPlateField label={t`Cliente`} span={2}>
          {order.customerName}
        </DataPlateField>
        <DataPlateField label={t`Aberta em`}>
          {formatInstant(order.openedAt, 'date')}
        </DataPlateField>
        <DataPlateField label={t`Instrumento`} span={2}>
          {order.assetName}
        </DataPlateField>
        <DataPlateField label={t`Tag`} mono>
          {order.assetTag}
        </DataPlateField>
        <DataPlateField label={t`Nº de série`} mono>
          {order.assetSerialNumber}
        </DataPlateField>
        <DataPlateField label={t`Valor`} mono>
          {value > 0 ? formatMoney(value, order.currency) : null}
        </DataPlateField>
        <DataPlateField
          label={t({ message: 'Unidade', context: 'organization unit' })}
        >
          {order.unitName}
        </DataPlateField>
        <DataPlateField label={t`Defeito relatado`} span={3} wrap>
          {order.claimedDefect}
        </DataPlateField>
      </DataPlate>

      <StageBlock
        label={t`Etapas da OS`}
        stages={serviceOrderStages(order)}
        next={serviceOrderNextSentence(order)}
      />

      {lane !== currentLane ? (
        <LaneMovedNote
          lane={lane === null ? null : intakeLane(lane).label}
          onShowLane={lane === null ? undefined : () => onShowLane(lane)}
        />
      ) : null}

      {action.kind !== 'none' ? (
        <DetailSection title={t`Ações`}>
          <div className="flex flex-wrap gap-2">
            {action.kind === 'open-calibration' ? (
              <Button
                disabled={Boolean(disabledReason)}
                render={
                  disabledReason ? undefined : (
                    <Link
                      to="/dashboard/jobs/new"
                      search={{
                        customerId: order.customerId,
                        assetId: order.assetId,
                        serviceOrderId: order.id,
                      }}
                    />
                  )
                }
              >
                <CalibrationIcon />
                {action.label}
              </Button>
            ) : action.kind === 'start-execution' ? (
              <Button
                disabled={Boolean(disabledReason)}
                loading={startExecution.isPending}
                onClick={() => startExecution.mutate(order.id)}
              >
                <WrenchIcon />
                {action.label}
              </Button>
            ) : (
              <Button
                disabled={Boolean(disabledReason)}
                render={disabledReason ? undefined : orderLink}
              >
                {SERVICE_ORDER_STAGE_OPEN_LABEL[action.stage]}
                <ChevronRightIcon />
              </Button>
            )}
          </div>
          {disabledReason ? (
            <p className="text-muted-foreground text-xs">{disabledReason}</p>
          ) : action.kind === 'stage-command' ? (
            <p className="text-muted-foreground text-xs">
              <Trans>Abre a OS na etapa, com o formulário dela.</Trans>
            </p>
          ) : null}
        </DetailSection>
      ) : null}

      <DetailSection title={t`Histórico`}>
        <Timeline
          label={t`Histórico da OS`}
          events={buildServiceOrderTimelineEvents(order.events)}
        />
      </DetailSection>
    </div>
  )
}
