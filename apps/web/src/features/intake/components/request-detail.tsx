import { useState, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, ChevronRightIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataPlate, DataPlateField } from '@calibra-facil/ui/data-plate'
import { Field } from '@calibra-facil/ui/field'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { Timeline } from '@calibra-facil/ui/record-timeline'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'

import { usePeekCan } from '@/components/list/peek-access'
import { jobKeys } from '@/features/jobs/keys'
import { requestKeys } from '@/features/requests/keys'
import {
  requestNextStep,
  requestPeekEvents,
  requestStages,
} from '@/features/requests/peek-model'
import {
  useCalibrationRequestDetailData,
  useRequestConversionServicesData,
} from '@/features/requests/queries'
import type { CalibrationRequestDetail } from '@/features/requests/types'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { calibraApi } from '@/utils/api'

import {
  buildApprovePayload,
  buildConvertPayload,
  buildRejectPayload,
  buildReviewPayload,
} from '../forms'
import { intakeKeys } from '../keys'
import { intakeLane, laneOfRequestStatus } from '../lanes'
import {
  approveThenConvert,
  buildConversionPlan,
  requestCommands,
  type ConversionPlan,
  type IntakeRequestCommand,
  type RequestCommandState,
} from '../request-commands'
import {
  DetailError,
  DetailSection,
  DetailSkeleton,
  IntakeDetailHeader,
  LaneMovedNote,
  StageBlock,
} from './detail-parts'
import { STATUS_HELP } from '@/lib/status-help'

const DELIVERY_LABEL: Record<
  CalibrationRequestDetail['deliveryMethod'],
  MessageDescriptor
> = {
  carrier: msg`Transportadora`,
  onsite: msg`No local do cliente`,
  dropoff: msg`Levar ao laboratório`,
}

const COMMAND_LABEL: Record<IntakeRequestCommand, MessageDescriptor> = {
  review: msg`Marcar em análise`,
  approve: msg`Aprovar`,
  approveAndConvert: msg`Aprovar e converter`,
  convert: msg`Converter em calibrações`,
  reject: msg`Recusar`,
}

/** Which enabled command is the pane's primary, in order of preference. */
const PRIMARY_ORDER: IntakeRequestCommand[] = [
  'approveAndConvert',
  'convert',
  'approve',
  'review',
]

/**
 * The detail pane of a request in Entrada: its plate, the request machine's
 * stage tracker and the commands legal now for this user. Every command is
 * the request page's own (`calibrationRequests.*`), server-confirmed: the
 * pane shows the new state only after the refetch, never before.
 */
export function IntakeRequestDetail({
  organizationId,
  id,
  enabled,
  currentLane,
  onShowLane,
  back,
}: {
  organizationId: string | null
  id: string
  enabled: boolean
  /** The lane on screen: the pane says when the request moved out of it. */
  currentLane: string
  onShowLane: (lane: string) => void
  /** Phone only: the "back to the list" control. */
  back?: ReactNode
}) {
  const queryClient = useQueryClient()
  const can = usePeekCan()
  // Outside the status-keyed body: the composite approves first, so the body
  // remounts on APPROVED and would lose a failure it kept itself.
  const [partialFailure, setPartialFailure] = useState<{
    id: string
    message: string
  } | null>(null)
  const detail = useCalibrationRequestDetailData({
    activeOrganizationId: organizationId,
    enabled,
    id,
  })
  const request = detail.data
  const needsServices =
    request?.status === 'PENDING' ||
    request?.status === 'UNDER_REVIEW' ||
    request?.status === 'APPROVED'
  const services = useRequestConversionServicesData({
    activeOrganizationId: organizationId,
    enabled: enabled && needsServices,
  })

  const org = organizationId ?? 'no-org'
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: requestKeys.detail(org, id) }),
      queryClient.invalidateQueries({ queryKey: requestKeys.listScope(org) }),
      queryClient.invalidateQueries({ queryKey: jobKeys.listScope(org) }),
      queryClient.invalidateQueries({ queryKey: intakeKeys.all }),
    ])
  }

  if (detail.error)
    return (
      <DetailError
        back={back}
        title={t`Não foi possível carregar a solicitação`}
        error={detail.error}
        onRetry={() => void detail.refetch()}
      />
    )
  if (!request) return <DetailSkeleton back={back} />

  const plan = buildConversionPlan(
    request,
    services.isLoading ? undefined : (services.data?.data ?? []),
  )
  return (
    <RequestDetailBody
      // A new status is a new set of commands: dialogs and drafts start over.
      key={`${id}:${request.status}`}
      request={request}
      id={id}
      plan={plan}
      commands={requestCommands(request, can, plan)}
      nextSentence={requestNextStep(request, can).sentence}
      // Shown while the request is still the approved one that failed to convert.
      partialFailure={
        partialFailure?.id === id && request.status === 'APPROVED'
          ? partialFailure.message
          : null
      }
      onPartialFailure={(message) => setPartialFailure({ id, message })}
      refresh={refresh}
      currentLane={currentLane}
      onShowLane={onShowLane}
      back={back}
    />
  )
}

function RequestDetailBody({
  request,
  id,
  plan,
  commands,
  nextSentence,
  partialFailure,
  onPartialFailure,
  refresh,
  currentLane,
  onShowLane,
  back,
}: {
  request: CalibrationRequestDetail
  id: string
  plan: ConversionPlan
  commands: RequestCommandState[]
  nextSentence: string
  partialFailure: string | null
  onPartialFailure: (message: string) => void
  refresh: () => Promise<void>
  currentLane: string
  onShowLane: (lane: string) => void
  back?: ReactNode
}) {
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | undefined>()
  const [convertOpen, setConvertOpen] = useState<
    'convert' | 'approveAndConvert' | null
  >(null)

  const review = useMutation({
    mutationFn: () =>
      calibraApi.calibrationRequests.review({
        params: { id },
        body: buildReviewPayload(request),
      }),
    onSuccess: async () => {
      await refresh()
      toast.success(t`Solicitação marcada em análise`)
    },
    onError: (error) => toast.error(error.message),
  })
  const approve = useMutation({
    mutationFn: () =>
      calibraApi.calibrationRequests.approve({
        params: { id },
        body: buildApprovePayload(request),
      }),
    onSuccess: async () => {
      await refresh()
      toast.success(t`Solicitação aprovada`)
    },
    onError: (error) => toast.error(error.message),
  })
  const reject = useMutation({
    mutationFn: (payload: { reason: string; internalNotes?: string }) =>
      calibraApi.calibrationRequests.reject({ params: { id }, body: payload }),
    onSuccess: async () => {
      setRejectOpen(false)
      await refresh()
      toast.success(t`Solicitação recusada`)
    },
  })
  const convertBody = () => {
    if (!plan.ready) throw new Error(plan.reason)
    return buildConvertPayload(request, plan.lines, plan.dueDate)
  }
  const convert = useMutation({
    mutationFn: () =>
      calibraApi.calibrationRequests.convert({
        params: { id },
        body: convertBody(),
      }),
    onSuccess: async (result) => {
      setConvertOpen(null)
      await refresh()
      toast.success(
        plural(
          { count: result.jobs.length },
          {
            0: '0 calibrações criadas',
            one: '# calibração criada',
            other: '# calibrações criadas',
          },
        ),
      )
    },
  })
  const approveAndConvert = useMutation({
    mutationFn: () =>
      approveThenConvert({
        approve: () =>
          calibraApi.calibrationRequests.approve({
            params: { id },
            body: buildApprovePayload(request),
          }),
        convert: () =>
          calibraApi.calibrationRequests.convert({
            params: { id },
            body: convertBody(),
          }),
      }),
    onSuccess: async (result) => {
      setConvertOpen(null)
      if (result.outcome === 'approvedOnly') {
        onPartialFailure(result.error.message)
        await refresh()
        toast.warning(t`Aprovada, mas a conversão falhou`)
        return
      }
      await refresh()
      toast.success(
        plural(
          { count: result.jobCodes.length },
          {
            0: 'Solicitação aprovada e convertida em 0 calibrações',
            one: 'Solicitação aprovada e convertida em # calibração',
            other: 'Solicitação aprovada e convertida em # calibrações',
          },
        ),
      )
    },
  })

  const pending =
    review.isPending ||
    approve.isPending ||
    reject.isPending ||
    convert.isPending ||
    approveAndConvert.isPending

  const run = (command: IntakeRequestCommand) => {
    switch (command) {
      case 'review':
        review.mutate()
        return
      case 'approve':
        approve.mutate()
        return
      case 'reject':
        reject.reset()
        setReasonError(undefined)
        setRejectOpen(true)
        return
      case 'convert':
      case 'approveAndConvert':
        convert.reset()
        approveAndConvert.reset()
        setConvertOpen(command)
        return
    }
  }

  const enabled = commands.filter((state) => !state.disabledReason)
  // The triage decision leads (spec §3.1: Entrada → "Aprovar e converter");
  // a reject is never the primary.
  const primary = PRIMARY_ORDER.map((command) =>
    enabled.find((state) => state.command === command),
  ).find((state) => state !== undefined)
  const ordered = primary
    ? [primary, ...commands.filter((state) => state !== primary)]
    : commands
  const lane = laneOfRequestStatus(request.status)
  const items = request.items.length
  const pendingItems = request.items.filter(
    (item) => item.convertedJobId === null,
  ).length
  const convertedItems = items - pendingItems
  const requestId = request.id

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <IntakeDetailHeader
        back={back}
        kindLabel={t`Solicitação`}
        openLabel={t`Abrir solicitação`}
        open={
          <Link
            to="/dashboard/requests/$id"
            params={{ id: String(request.id) }}
          />
        }
      />
      <DataPlate
        label={t`Dados da solicitação`}
        variant="plain"
        icon={<CalibrationRequestIcon />}
        title={<span className="font-mono">#{request.id}</span>}
        status={
          <StatusBadge
            tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}
            description={STATUS_HELP.calibrationRequest[request.status]}
          >
            {CALIBRATION_REQUEST_STATUS.label(request.status)}
          </StatusBadge>
        }
        columns={3}
      >
        <DataPlateField label={t`Cliente`} span={2}>
          {request.customerName}
        </DataPlateField>
        <DataPlateField label={t`Instrumentos`} mono>
          {String(items)}
        </DataPlateField>
        <DataPlateField label={t`Enviada em`}>
          {formatInstant(request.submittedAt, 'date')}
        </DataPlateField>
        <DataPlateField label={t`Prazo pedido`}>
          {request.requestedDueDate
            ? formatCalendarDate(request.requestedDueDate, 'date')
            : null}
        </DataPlateField>
        <DataPlateField label={t`Envio`}>
          {i18n._(DELIVERY_LABEL[request.deliveryMethod])}
        </DataPlateField>
        <DataPlateField label={t`Solicitado por`}>
          {request.submittedByName}
        </DataPlateField>
        {request.observations?.trim() ? (
          <DataPlateField
            label={t`Observações do cliente`}
            // The whole row at every width (a phone's plate has 2 columns).
            className="col-span-full"
            wrap
          >
            {request.observations.trim()}
          </DataPlateField>
        ) : null}
      </DataPlate>

      <StageBlock
        label={t`Etapas da solicitação`}
        stages={requestStages(request)}
        next={nextSentence}
      />

      {lane !== currentLane ? (
        <LaneMovedNote
          lane={lane === null ? null : intakeLane(lane).label}
          onShowLane={lane === null ? undefined : () => onShowLane(lane)}
        />
      ) : null}

      {partialFailure ? (
        <Alert variant="warning">
          <AlertTitle>
            <Trans>Aprovada, mas a conversão falhou</Trans>
          </AlertTitle>
          <AlertDescription>
            <Trans>
              A solicitação foi aprovada e continua aprovada, em “Pronto para a
              bancada”. Nenhuma calibração foi criada: {partialFailure}. Tente
              converter de novo ou ajuste a conversão na página da solicitação.
            </Trans>
          </AlertDescription>
        </Alert>
      ) : null}

      {request.status === 'REJECTED' ? (
        <Alert variant="error">
          <AlertTitle>
            <Trans>Solicitação recusada</Trans>
          </AlertTitle>
          <AlertDescription>
            {request.rejectionReason ?? t`Sem motivo registrado.`}
            {request.rejectedAt ? (
              <>
                {' '}
                · {request.rejectedByName ?? t`Laboratório`},{' '}
                {formatInstant(request.rejectedAt, 'date-time')}
              </>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {commands.length > 0 ? (
        <DetailSection title={t`Ações`}>
          <div className="flex flex-wrap gap-2">
            {ordered.map((state) => (
              <Button
                key={state.command}
                variant={
                  state.command === 'reject'
                    ? 'destructive-outline'
                    : state.command === primary?.command
                      ? 'default'
                      : 'outline'
                }
                disabled={Boolean(state.disabledReason) || pending}
                loading={
                  (state.command === 'review' && review.isPending) ||
                  (state.command === 'approve' && approve.isPending)
                }
                onClick={() => run(state.command)}
              >
                {state.command === 'approve' ||
                state.command === 'approveAndConvert' ? (
                  <CheckIcon />
                ) : null}
                {i18n._(COMMAND_LABEL[state.command])}
              </Button>
            ))}
          </div>
          <CommandReasons commands={commands} />
          {plan.ready &&
          commands.some(
            (state) =>
              (state.command === 'convert' ||
                state.command === 'approveAndConvert') &&
              !state.disabledReason,
          ) ? (
            <p className="text-muted-foreground text-xs">
              {conversionNote(plan.dueDate)}
            </p>
          ) : null}
        </DetailSection>
      ) : null}

      <DetailSection title={t`Instrumentos (${items})`}>
        {/* Rows under hairlines, not a box inside the pane's card. */}
        <ul className="flex flex-col divide-y border-y">
          {request.items.map((item) => (
            <li
              key={item.id}
              className="flex min-w-0 items-center justify-between gap-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="truncate font-medium text-sm">{item.assetName}</p>
                <p className="truncate text-muted-foreground text-xs">
                  <span className="font-mono">{item.assetTag}</span>
                  {item.assetTypeName ? ` · ${item.assetTypeName}` : ''}
                </p>
              </div>
              {item.convertedJobCode ? (
                <span className="shrink-0 font-mono text-muted-foreground text-xs">
                  {item.convertedJobCode}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
        {pendingItems < items && pendingItems > 0 ? (
          <p className="text-muted-foreground text-xs">
            <Trans>
              {convertedItems} de {items} já convertidos.
            </Trans>
          </p>
        ) : null}
      </DetailSection>

      <DetailSection title={t`Histórico`}>
        <Timeline
          label={t`Histórico da solicitação`}
          events={requestPeekEvents(request)}
        />
      </DetailSection>

      <ConfirmActionDialog
        open={rejectOpen}
        onOpenChange={(open) => {
          setRejectOpen(open)
          if (!open) reject.reset()
        }}
        title={t`Recusar a solicitação #${requestId}?`}
        description={plural(items, {
          0: 'Os 0 instrumentos não serão convertidos em calibração. A recusa é definitiva e fica visível para o cliente com o motivo, quem recusou e quando.',
          one: 'O instrumento não será convertido em calibração. A recusa é definitiva e fica visível para o cliente com o motivo, quem recusou e quando.',
          other:
            'Os # instrumentos não serão convertidos em calibração. A recusa é definitiva e fica visível para o cliente com o motivo, quem recusou e quando.',
        })}
        confirmLabel={t`Recusar solicitação`}
        destructive
        pending={reject.isPending}
        error={reject.error?.message}
        onConfirm={() => {
          const result = buildRejectPayload(request, reason)
          if (!result.ok) {
            setReasonError(result.error)
            return
          }
          reject.mutate(result.payload)
        }}
      >
        <Field
          label={t`Motivo da recusa`}
          description={t`Obrigatório. Fica registrado no histórico.`}
          error={reasonError}
        >
          <Textarea
            value={reason}
            onChange={(event) => {
              setReason(event.target.value)
              if (reasonError) setReasonError(undefined)
            }}
            placeholder={t`Ex.: instrumento fora do escopo do laboratório.`}
          />
        </Field>
      </ConfirmActionDialog>

      <ConfirmActionDialog
        open={convertOpen !== null}
        onOpenChange={(open) => {
          if (!open) setConvertOpen(null)
        }}
        title={
          convertOpen === 'approveAndConvert'
            ? t`Aprovar e converter a solicitação #${requestId}?`
            : t`Converter a solicitação #${requestId}?`
        }
        description={convertDescription({
          approveFirst: convertOpen === 'approveAndConvert',
          count: pendingItems,
          customer: request.customerName,
          onsite: request.deliveryMethod === 'onsite',
        })}
        confirmLabel={
          convertOpen === 'approveAndConvert'
            ? t`Aprovar e converter`
            : t`Converter`
        }
        pending={convert.isPending || approveAndConvert.isPending}
        error={(convert.error ?? approveAndConvert.error)?.message}
        onConfirm={() => {
          if (convertOpen === 'approveAndConvert') approveAndConvert.mutate()
          else convert.mutate()
        }}
      />
    </div>
  )
}

/** What the conversion sends, under the commands. */
function conversionNote(dueDate: string | undefined) {
  if (!dueDate) {
    return t`A conversão usa o serviço compatível de cada instrumento, sem técnico atribuído. Para escolher outro técnico ou prazo, abra a solicitação.`
  }
  const date = formatCalendarDate(dueDate, 'date')
  return t`A conversão usa o serviço compatível de cada instrumento, sem técnico atribuído, com prazo em ${date}. Para escolher outro técnico ou prazo, abra a solicitação.`
}

/** The conversion dialog's sentence: what is created, for whom, and how. */
function convertDescription({
  approveFirst,
  count,
  customer,
  onsite,
}: {
  approveFirst: boolean
  count: number
  customer: string
  onsite: boolean
}) {
  if (approveFirst) {
    return onsite
      ? plural(count, {
          0: `A solicitação é aprovada e, em seguida, 0 calibrações serão criadas para ${customer}, agrupadas em uma visita. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
          one: `A solicitação é aprovada e, em seguida, # calibração será criada para ${customer}, agrupadas em uma visita. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
          other: `A solicitação é aprovada e, em seguida, # calibrações serão criadas para ${customer}, agrupadas em uma visita. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
        })
      : plural(count, {
          0: `A solicitação é aprovada e, em seguida, 0 calibrações serão criadas para ${customer}. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
          one: `A solicitação é aprovada e, em seguida, # calibração será criada para ${customer}. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
          other: `A solicitação é aprovada e, em seguida, # calibrações serão criadas para ${customer}. Se a conversão falhar, a solicitação continua aprovada e pode ser convertida depois.`,
        })
  }
  return onsite
    ? plural(count, {
        0: `0 calibrações serão criadas para ${customer}, agrupadas em uma visita.`,
        one: `# calibração será criada para ${customer}, agrupadas em uma visita.`,
        other: `# calibrações serão criadas para ${customer}, agrupadas em uma visita.`,
      })
    : plural(count, {
        0: `0 calibrações serão criadas para ${customer}.`,
        one: `# calibração será criada para ${customer}.`,
        other: `# calibrações serão criadas para ${customer}.`,
      })
}

/** Why a listed command cannot run now, one line each (never a silent disable). */
function CommandReasons({
  commands,
}: {
  commands: readonly RequestCommandState[]
}) {
  const blocked = commands.filter((state) => state.disabledReason)
  if (blocked.length === 0) return null
  // One reason said once even when several commands share it.
  const reasons = [...new Set(blocked.map((state) => state.disabledReason))]
  return (
    <ul className="flex flex-col gap-1 text-muted-foreground text-xs">
      {reasons.map((reason) => (
        <li key={reason} className="flex items-start gap-1.5">
          <ChevronRightIcon className="mt-0.5 size-3 shrink-0 opacity-60" />
          <span>
            {blocked
              .filter((state) => state.disabledReason === reason)
              .map((state) => i18n._(COMMAND_LABEL[state.command]))
              .join(', ')}
            : {reason}
          </span>
        </li>
      ))}
    </ul>
  )
}
