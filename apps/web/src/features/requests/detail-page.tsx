import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Calendar03Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Location01Icon,
  SentIcon,
  Tick02Icon,
  UserIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import {
  CALIBRATION_REQUEST_MACHINE,
  CALIBRATION_REQUEST_STATUS,
} from '@calibra-facil/schemas/machines'
import { formatAddress } from '@calibra-facil/shared/address'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { calibraApi } from '@/utils/api'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import {
  EventTimeline,
  type EventTimelineItem,
} from '@/components/event-timeline'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import {
  focusPageHeaderAfterRender,
  pageHeaderFocusTarget,
} from '@/shared/page-header-focus'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  RecordIconTile,
  RelatedRecords,
  type RelatedRecord,
} from '@/shared/related-records'
import {
  useCalibrationRequestDetailData,
  useRequestConversionServicesData,
  useRequestTechniciansData,
} from '@/features/requests/queries'
import type {
  CalibrationRequestDetail,
  CalibrationRequestItem,
  RequestConversionService,
  RequestTechnician,
} from '@/features/requests/types'
import { requestKeys } from '@/features/requests/keys'
import { jobKeys } from '@/features/jobs/keys'

type ConversionDraft = {
  serviceId: string
  technicianId: string
  dueDate: string
}

function getCompatibleServices(
  services: Array<RequestConversionService>,
  item: CalibrationRequestItem,
) {
  return services.filter(
    (service) =>
      service.methodId !== null &&
      service.methodStatus === 'PUBLISHED' &&
      (!service.assetTypeId || service.assetTypeId === item.assetTypeId),
  )
}

function buildInitialConversionDrafts(
  request: CalibrationRequestDetail,
  services: Array<RequestConversionService>,
) {
  const drafts: Record<number, ConversionDraft> = Object.fromEntries(
    request.items.map((item) => {
      const compatibleServices = getCompatibleServices(services, item)

      return [
        item.id,
        {
          serviceId:
            !item.convertedJobId && compatibleServices.length === 1
              ? String(compatibleServices[0].id)
              : '',
          technicianId: '',
          // On-site requests carry a preferred visit date — seed the per-item
          // due date from it so the technician/trip date defaults sensibly.
          dueDate:
            (request.preferredVisitDate ?? request.requestedDueDate)
              ? new Date(
                  (request.preferredVisitDate ?? request.requestedDueDate)!,
                )
                  .toISOString()
                  .slice(0, 10)
              : '',
        },
      ]
    }),
  )
  return drafts
}

const DELIVERY_LABELS = {
  carrier: 'Transportadora',
  onsite: 'No local do cliente',
  lab: 'Levar ao laboratório',
} as const

function deliveryLabel(method: CalibrationRequestDetail['deliveryMethod']) {
  if (method === 'carrier') return DELIVERY_LABELS.carrier
  if (method === 'onsite') return DELIVERY_LABELS.onsite
  return DELIVERY_LABELS.lab
}

/** What happened to the request, newest first, from the stamps on the record. */
function buildRequestTimeline(
  request: CalibrationRequestDetail,
): EventTimelineItem[] {
  const items: EventTimelineItem[] = [
    {
      id: 'submitted',
      title: 'Solicitação enviada',
      timestamp: request.submittedAt,
      actor: request.submittedByName,
      icon: SentIcon,
    },
    {
      id: 'reviewed',
      title: 'Em análise',
      timestamp: request.reviewedAt,
      actor: request.reviewedByName,
      icon: ViewIcon,
    },
    {
      id: 'approved',
      title: 'Aprovada',
      timestamp: request.approvedAt,
      actor: request.approvedByName,
      icon: Tick02Icon,
    },
    {
      id: 'rejected',
      title: 'Recusada',
      timestamp: request.rejectedAt,
      actor: request.rejectedByName,
      icon: Cancel01Icon,
    },
    {
      id: 'converted',
      title: 'Convertida em calibrações',
      timestamp: request.convertedAt,
      actor: request.convertedByName,
      icon: CheckmarkCircle02Icon,
    },
  ]
  return items
    .filter((item) => item.timestamp)
    .toSorted((a, b) => (b.timestamp ?? '').localeCompare(a.timestamp ?? ''))
}

function RequestWorkbench({
  request,
  requestId,
  services,
  technicians,
  servicesLoading,
  onInvalidate,
}: {
  request: CalibrationRequestDetail
  requestId: string
  services: Array<RequestConversionService>
  technicians: Array<RequestTechnician>
  servicesLoading: boolean
  onInvalidate: () => Promise<void>
}) {
  const [internalNotes, setInternalNotes] = useState(
    request.internalNotes || '',
  )
  const [rejectionReason, setRejectionReason] = useState(
    request.rejectionReason || '',
  )
  // What the user changed, on top of the defaults derived from the request and
  // the published services. Services usually arrive after the page mounts; the
  // defaults follow them without resetting anything typed.
  const [draftEdits, setDraftEdits] = useState<
    Record<number, Partial<ConversionDraft>>
  >({})
  const conversionDrafts = useMemo(() => {
    const defaults = buildInitialConversionDrafts(request, services)
    return Object.fromEntries(
      Object.entries(defaults).map(([itemId, draft]) => [
        itemId,
        { ...draft, ...draftEdits[Number(itemId)] },
      ]),
    )
  }, [draftEdits, request, services])
  const [rejectOpen, setRejectOpen] = useState(false)
  const [reasonTouched, setReasonTouched] = useState(false)
  // Set once the rejection went through: the button that opened the dialog is
  // gone by then, so focus goes to the page header instead.
  const rejected = useRef(false)
  // On-site: schedule one visit (date + technician) for the whole trip.
  const isOnsiteRequest = request.deliveryMethod === 'onsite'
  const [visitScheduledAt, setVisitScheduledAt] = useState(
    request.preferredVisitDate
      ? new Date(request.preferredVisitDate).toISOString().slice(0, 10)
      : '',
  )
  const [visitTechnicianId, setVisitTechnicianId] = useState('')

  const pendingConversionItems = useMemo(
    () => request.items.filter((item) => item.convertedJobId === null),
    [request.items],
  )

  const reviewMutation = useMutation({
    mutationFn: async () => {
      await calibraApi.calibrationRequests.review({
        params: { id: requestId },
        body: { internalNotes: internalNotes || undefined },
      })
    },
    onSuccess: async () => {
      await onInvalidate()
      toast.success('Solicitação movida para análise')
    },
    onError: (error) => toast.error(error.message),
  })

  const approveMutation = useMutation({
    mutationFn: async () => {
      await calibraApi.calibrationRequests.approve({
        params: { id: requestId },
        body: { internalNotes: internalNotes || undefined },
      })
    },
    onSuccess: async () => {
      await onInvalidate()
      toast.success('Solicitação aprovada')
    },
    onError: (error) => toast.error(error.message),
  })

  const rejectMutation = useMutation({
    mutationFn: async () => {
      await calibraApi.calibrationRequests.reject({
        params: { id: requestId },
        body: {
          reason: rejectionReason,
          internalNotes: internalNotes || undefined,
        },
      })
    },
    onSuccess: async () => {
      rejected.current = true
      setRejectOpen(false)
      await onInvalidate()
      // The refetch moves the request to REJECTED, which remounts this keyed
      // workbench together with the dialog (and its `finalFocus`): park focus on
      // the page header explicitly so it never falls to <body>.
      focusPageHeaderAfterRender()
      toast.success('Solicitação recusada')
    },
    onError: (error) => toast.error(error.message),
  })

  const convertMutation = useMutation({
    mutationFn: async () => {
      const payload = pendingConversionItems.map((item) => {
        const draft = conversionDrafts[item.id]

        return {
          itemId: item.id,
          serviceId: Number(draft?.serviceId),
          technicianId: draft?.technicianId || undefined,
          dueDate: draft?.dueDate
            ? new Date(`${draft.dueDate}T12:00:00`).toISOString()
            : undefined,
        }
      })

      await calibraApi.calibrationRequests.convert({
        params: { id: requestId },
        body: {
          items: payload,
          visit: isOnsiteRequest
            ? {
                scheduledAt: visitScheduledAt
                  ? new Date(`${visitScheduledAt}T12:00:00`).toISOString()
                  : null,
                technicianId: visitTechnicianId || null,
              }
            : undefined,
        },
      })
    },
    onSuccess: async () => {
      await onInvalidate()
      toast.success('Solicitação convertida em calibrações')
    },
    onError: (error) => toast.error(error.message),
  })

  const conversionBlockedReason = useMemo(() => {
    if (!CALIBRATION_REQUEST_MACHINE.canTransition(request.status, 'convert'))
      return null
    if (pendingConversionItems.length === 0) {
      return 'Todos os instrumentos desta solicitação já foram convertidos.'
    }
    if (servicesLoading) {
      return 'Carregando serviços compatíveis para conversão.'
    }

    const itemsWithoutService = pendingConversionItems.filter((item) => {
      const draft = conversionDrafts[item.id]
      return !draft?.serviceId
    })

    if (itemsWithoutService.length === 0) return null

    const itemsWithoutCompatibleService = itemsWithoutService.filter((item) => {
      const compatibleServices = getCompatibleServices(services, item)
      return compatibleServices.length === 0
    })

    if (itemsWithoutCompatibleService.length > 0) {
      return 'Há instrumentos sem serviço compatível publicado. Ajuste os serviços cadastrados antes de converter.'
    }

    return 'Escolha um serviço para cada instrumento para liberar a conversão.'
  }, [
    conversionDrafts,
    pendingConversionItems,
    request.status,
    services,
    servicesLoading,
  ])

  const canConvert = useMemo(() => {
    if (!CALIBRATION_REQUEST_MACHINE.canTransition(request.status, 'convert'))
      return false
    return pendingConversionItems.length > 0 && !conversionBlockedReason
  }, [conversionBlockedReason, pendingConversionItems.length, request.status])

  const isSubmitting =
    reviewMutation.isPending ||
    approveMutation.isPending ||
    rejectMutation.isPending ||
    convertMutation.isPending

  const canDecide = CALIBRATION_REQUEST_MACHINE.canTransition(
    request.status,
    'approve',
  )
  const canReject = CALIBRATION_REQUEST_MACHINE.canTransition(
    request.status,
    'reject',
  )
  const isApproved = request.status === 'APPROVED'
  const rejectReady = rejectionReason.trim().length >= 3

  const updateDraft = (itemId: number, patch: Partial<ConversionDraft>) =>
    setDraftEdits((current) => ({
      ...current,
      [itemId]: { ...current[itemId], ...patch },
    }))

  const rejectSubject =
    request.items.length === 1
      ? 'o instrumento'
      : `os ${request.items.length} instrumentos`
  const rejectConsequence = isApproved
    ? `A aprovação é desfeita e ${rejectSubject}`
    : `${rejectSubject.charAt(0).toUpperCase()}${rejectSubject.slice(1)}`

  const reasonError =
    reasonTouched && !rejectReady
      ? 'Informe o motivo da recusa (mínimo de 3 caracteres).'
      : undefined
  const rejectButton = canReject ? (
    <Button
      variant="destructive-outline"
      disabled={isSubmitting}
      onClick={() => {
        setReasonTouched(false)
        setRejectOpen(true)
      }}
    >
      Recusar
    </Button>
  ) : null
  const rejectDialog = canReject ? (
    <ConfirmActionDialog
      open={rejectOpen}
      onOpenChange={setRejectOpen}
      title={`Recusar a solicitação #${request.id}?`}
      description={
        <>
          {rejectConsequence}{' '}
          {request.items.length === 1
            ? 'não será convertido'
            : 'não serão convertidos'}{' '}
          em calibração. A recusa é definitiva: para atender{' '}
          {request.customerName} depois, será preciso uma nova solicitação ou
          uma calibração manual.
        </>
      }
      confirmLabel="Recusar solicitação"
      destructive
      pending={rejectMutation.isPending}
      finalFocus={() => (rejected.current ? pageHeaderFocusTarget() : true)}
      onConfirm={() => {
        // The button stays enabled so a too-short reason says what is wrong
        // instead of leaving a dimmed button to guess from.
        if (!rejectReady) {
          setReasonTouched(true)
          return
        }
        rejectMutation.mutate()
      }}
    >
      <Field
        label="Motivo da recusa"
        description="Obrigatório. Fica registrado no histórico."
        error={reasonError}
      >
        <Textarea
          value={rejectionReason}
          onChange={(event) => setRejectionReason(event.target.value)}
          onBlur={() => setReasonTouched(rejectionReason.length > 0)}
          placeholder="Ex.: instrumento sem uso declarado."
        />
      </Field>
    </ConfirmActionDialog>
  ) : null

  return (
    <>
      {rejectDialog}
      {canDecide ? (
        <Card>
          <CardHeader>
            <CardTitle render={<h2 />}>Triar solicitação</CardTitle>
            <CardDescription>
              Revise o pedido e decida. Aprovar libera a conversão dos
              instrumentos em calibrações.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Field
              label="Notas internas"
              description="Visíveis só para a equipe do laboratório."
            >
              <Textarea
                value={internalNotes}
                onChange={(event) => setInternalNotes(event.target.value)}
                placeholder="Ex.: confirmar faixa de medição com o cliente."
              />
            </Field>
          </CardContent>
          <CardFooter className="flex flex-wrap justify-end gap-2">
            {rejectButton}
            <Button
              variant="outline"
              onClick={() => reviewMutation.mutate()}
              disabled={isSubmitting}
            >
              Marcar em análise
            </Button>
            <Button
              onClick={() => approveMutation.mutate()}
              disabled={isSubmitting}
            >
              <HugeiconsIcon icon={Tick02Icon} />
              Aprovar
            </Button>
          </CardFooter>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle render={<h2 />}>
            Instrumentos{' '}
            <span className="font-normal text-muted-foreground tabular-nums">
              {request.items.length}
            </span>
          </CardTitle>
          <CardDescription>
            {isApproved
              ? 'Escolha o serviço, o técnico e o prazo de cada calibração.'
              : 'Os equipamentos que o cliente pediu para calibrar.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {isApproved && isOnsiteRequest ? (
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4">
              <div>
                <p className="flex items-center gap-2 font-medium text-sm">
                  <HugeiconsIcon
                    icon={Location01Icon}
                    className="size-4 text-primary"
                  />
                  Visita no cliente
                </p>
                <p className="mt-0.5 text-muted-foreground text-xs">
                  Os instrumentos abaixo viram calibrações da mesma visita.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Data da visita">
                  <Input
                    type="date"
                    value={visitScheduledAt}
                    onChange={(event) =>
                      setVisitScheduledAt(event.target.value)
                    }
                  />
                </Field>
                <Field label="Técnico da visita">
                  <Select
                    value={visitTechnicianId || 'unassigned'}
                    onValueChange={(value) =>
                      setVisitTechnicianId(
                        !value || value === 'unassigned' ? '' : value,
                      )
                    }
                  >
                    <SelectTrigger>
                      <span>
                        {visitTechnicianId
                          ? technicians.find(
                              (technician) =>
                                technician.id === visitTechnicianId,
                            )?.name || 'Selecione'
                          : 'A definir'}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">A definir</SelectItem>
                      {technicians.map((technician) => (
                        <SelectItem key={technician.id} value={technician.id}>
                          {technician.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </div>
          ) : null}

          <ul className="flex flex-col divide-y rounded-xl border">
            {request.items.map((item) => {
              const draft = conversionDrafts[item.id] ?? {
                serviceId: '',
                technicianId: '',
                dueDate: '',
              }
              const compatibleServices = getCompatibleServices(services, item)

              return (
                <li key={item.id} className="flex flex-col gap-4 p-4">
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden
                      className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary"
                    >
                      <HugeiconsIcon
                        icon={MeasuringInstrumentIcon}
                        className="size-5"
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-sm">
                        {item.assetName}{' '}
                        <span className="font-mono font-normal text-muted-foreground text-xs">
                          {item.assetTag}
                        </span>
                      </p>
                      <p className="text-muted-foreground text-xs">
                        Série{' '}
                        <span className="font-mono">
                          {item.assetSerialNumber}
                        </span>
                        {item.assetManufacturer
                          ? ` · ${item.assetManufacturer}`
                          : ''}
                        {item.assetTypeName ? ` · ${item.assetTypeName}` : ''}
                      </p>
                    </div>
                    {item.convertedJobId ? (
                      <Button
                        variant="outline"
                        size="sm"
                        render={
                          <Link
                            to="/dashboard/jobs/$id"
                            params={{ id: String(item.convertedJobId) }}
                          />
                        }
                      >
                        <span className="font-mono">
                          {item.convertedJobCode}
                        </span>
                      </Button>
                    ) : null}
                  </div>

                  {item.convertedJobCode && item.convertedServiceName ? (
                    <p className="text-muted-foreground text-xs">
                      Convertido em calibração · {item.convertedServiceName}
                    </p>
                  ) : null}

                  {isApproved && !item.convertedJobId ? (
                    <div className="grid gap-3 sm:grid-cols-3">
                      <Field label="Serviço">
                        <Select
                          value={draft.serviceId || 'placeholder'}
                          onValueChange={(value) =>
                            updateDraft(item.id, {
                              serviceId:
                                !value || value === 'placeholder' ? '' : value,
                            })
                          }
                        >
                          <SelectTrigger>
                            <span>
                              {draft.serviceId
                                ? compatibleServices.find(
                                    (service) =>
                                      String(service.id) === draft.serviceId,
                                  )?.name || 'Selecione'
                                : servicesLoading
                                  ? 'Carregando…'
                                  : 'Selecione'}
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="placeholder">
                              Selecione
                            </SelectItem>
                            {compatibleServices.map((service) => (
                              <SelectItem
                                key={service.id}
                                value={String(service.id)}
                              >
                                {service.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label="Técnico">
                        <Select
                          value={draft.technicianId || 'unassigned'}
                          onValueChange={(value) =>
                            updateDraft(item.id, {
                              technicianId:
                                !value || value === 'unassigned' ? '' : value,
                            })
                          }
                        >
                          <SelectTrigger>
                            <span>
                              {draft.technicianId
                                ? technicians.find(
                                    (technician) =>
                                      technician.id === draft.technicianId,
                                  )?.name || 'Selecione'
                                : 'Não atribuído'}
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="unassigned">
                              Não atribuído
                            </SelectItem>
                            {technicians.map((technician) => (
                              <SelectItem
                                key={technician.id}
                                value={technician.id}
                              >
                                {technician.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                      <Field label="Prazo">
                        <Input
                          type="date"
                          value={draft.dueDate}
                          onChange={(event) =>
                            updateDraft(item.id, {
                              dueDate: event.target.value,
                            })
                          }
                        />
                      </Field>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </CardContent>

        {isApproved ? (
          <CardFooter className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 flex-1 text-pretty text-muted-foreground text-sm">
              {conversionBlockedReason ??
                `${pendingConversionItems.length} ${
                  pendingConversionItems.length === 1
                    ? 'calibração será criada'
                    : 'calibrações serão criadas'
                }${isOnsiteRequest ? ' e agrupadas em uma visita' : ''}.`}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {rejectButton}
              <Button
                onClick={() => convertMutation.mutate()}
                disabled={!canConvert || isSubmitting}
              >
                Converter em calibrações
              </Button>
            </div>
          </CardFooter>
        ) : null}
      </Card>
    </>
  )
}

export function CalibrationRequestDetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const organizationQueryKey = activeOrganizationId ?? 'no-org'

  const queryEnabled =
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable

  const detailQuery = useCalibrationRequestDetailData({
    activeOrganizationId,
    enabled: queryEnabled,
    id,
  })

  const servicesQuery = useRequestConversionServicesData({
    activeOrganizationId,
    enabled: queryEnabled,
  })

  const techniciansQuery = useRequestTechniciansData({
    activeOrganizationId,
    enabled: queryEnabled,
  })

  const request = detailQuery.data

  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: requestKeys.detail(organizationQueryKey, id),
      }),
      queryClient.invalidateQueries({
        queryKey: requestKeys.listScope(organizationQueryKey),
      }),
      queryClient.invalidateQueries({
        queryKey: jobKeys.listScope(organizationQueryKey),
      }),
    ])
  }

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title="Solicitação indisponível offline" />
  }

  if (detailQuery.isLoading) {
    return <DetailSkeleton />
  }

  if (detailQuery.error || !request) {
    return (
      <PageContainer>
        <PageHeader
          title="Solicitação"
          back={{
            label: 'Solicitações',
            render: <Link to="/dashboard/requests" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar a solicitação</AlertTitle>
          <AlertDescription>
            Ela pode ter sido removida ou você não tem acesso a ela.
          </AlertDescription>
          <div className="mt-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void detailQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const onsiteAddressText = formatAddress(request.onsiteAddress)
  // A new status is a different set of controls, so it starts a fresh
  // workbench; a refetch of the same status must not reset notes or drafts.
  const triagePanelKey = [organizationQueryKey, id, request.status].join(':')

  const itemsTotal = request.items.length
  const convertedItems = request.items.filter(
    (item) => item.convertedJobId !== null,
  )
  const related: RelatedRecord[] = convertedItems.map((item) => ({
    key: `job-${item.convertedJobId}`,
    kind: 'calibration',
    title: item.convertedJobCode ?? `Calibração ${item.convertedJobId}`,
    mono: true,
    subtitle: item.assetName,
    render: (
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: String(item.convertedJobId) }}
      />
    ),
  }))

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: 'Solicitações',
          render: <Link to="/dashboard/requests" />,
        }}
        media={<RecordIconTile kind="request" />}
        title={`Solicitação #${request.id}`}
        titleAdornment={
          <StatusBadge tone={CALIBRATION_REQUEST_STATUS.tone(request.status)}>
            {CALIBRATION_REQUEST_STATUS.label(request.status)}
          </StatusBadge>
        }
        meta={[
          {
            icon: UserIcon,
            label: (
              <Link
                to="/dashboard/clients/$id/overview"
                params={{ id: String(request.customerId) }}
                className="hover:text-foreground hover:underline"
              >
                {request.customerName}
              </Link>
            ),
          },
          {
            icon: Calendar03Icon,
            label: `Enviada em ${formatInstant(request.submittedAt, 'date')}`,
          },
          {
            label: `${itemsTotal} ${itemsTotal === 1 ? 'instrumento' : 'instrumentos'}${
              convertedItems.length > 0
                ? ` · ${convertedItems.length} convertido${convertedItems.length === 1 ? '' : 's'}`
                : ''
            }`,
          },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {request.status === 'REJECTED' && request.rejectionReason ? (
            <Alert variant="error">
              <AlertTitle>Solicitação recusada</AlertTitle>
              <AlertDescription>{request.rejectionReason}</AlertDescription>
            </Alert>
          ) : null}

          {request.observations?.trim() ? (
            <section
              aria-labelledby="request-observations"
              className="rounded-xl border bg-card p-4 shadow-xs/5"
            >
              <h2
                id="request-observations"
                className="font-medium text-muted-foreground text-sm"
              >
                Observações do cliente
              </h2>
              <p className="mt-1.5 text-pretty text-sm">
                {request.observations.trim()}
              </p>
            </section>
          ) : null}

          <RequestWorkbench
            key={triagePanelKey}
            request={request}
            requestId={id}
            services={servicesQuery.data?.data ?? []}
            technicians={techniciansQuery.data?.data ?? []}
            servicesLoading={servicesQuery.isLoading}
            onInvalidate={invalidate}
          />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Prazo pedido" mono>
                {formatCalendarDate(request.requestedDueDate, 'date')}
              </DetailsItem>
              <DetailsItem label="Envio">
                {deliveryLabel(request.deliveryMethod)}
              </DetailsItem>
              {request.deliveryMethod === 'onsite' ? (
                <>
                  <DetailsItem label="Visita preferida" mono>
                    {formatCalendarDate(request.preferredVisitDate, 'date')}
                  </DetailsItem>
                  <DetailsItem label="Endereço">
                    {onsiteAddressText || 'Cadastro do cliente'}
                  </DetailsItem>
                </>
              ) : null}
              <DetailsItem label="Solicitado por">
                {request.submittedByName}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <RelatedRecords records={related} title="Calibrações geradas" />

          <DetailsSection title="Histórico">
            <div className="rounded-xl border bg-card p-4 shadow-xs/5">
              <EventTimeline
                items={buildRequestTimeline(request)}
                compact
                emptyMessage="Nenhum evento registrado"
              />
            </div>
          </DetailsSection>
        </aside>
      </div>
    </PageContainer>
  )
}

function DetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-56 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}
