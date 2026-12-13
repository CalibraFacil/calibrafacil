import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  MapPinIcon,
  PlusIcon,
  SendIcon,
  UserIcon,
  XIcon,
} from 'lucide-react'

import { calibraApi } from '@/utils/api'
import {
  VISIT_MACHINE,
  VISIT_STATUS,
  isVisitTerminal,
} from '@calibra-facil/schemas/machines'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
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
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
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
import { useSession } from '@calibra-facil/auth/client'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import {
  RecordIconTile,
  RelatedRecords,
  type RelatedRecord,
} from '@/shared/related-records'
import { useRequestTechniciansData } from '@/features/requests/queries'
import {
  useNewJobCustomerAssetsData,
  useNewJobServicesData,
} from '@/features/jobs/queries'
import {
  buildVisitAcceptRescheduleInput,
  buildVisitConfirmInput,
  buildVisitRescheduleInput,
  formatVisitDay,
  visitCancelNotice,
  visitCancelRecipients,
  visitDateInputValue,
} from '@/features/visits/forms'
import { useVisitDetailData } from '@/features/visits/queries'
import {
  preferredPeriodLabel,
  type VisitDetail,
  type VisitDetailJob,
  type VisitPendingRescheduleRequest,
  type VisitReschedulePreferredWindow,
} from '@/features/visits/types'
import { formatAddress } from '@calibra-facil/shared/address'
import { formatInstant } from '@calibra-facil/shared/format'
import { visitKeys } from '@/features/visits/keys'
import { STATUS_HELP } from '@/lib/status-help'

export function VisitDetailPage({ visitId }: { visitId: number }) {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()

  const enabled =
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable

  const { data, isLoading, error, refetch } = useVisitDetailData({
    visitId,
    enabled,
  })

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title={t`Visitas indisponíveis offline`} />
  }

  if (isLoading) {
    return <DetailSkeleton />
  }

  if (error || !data) {
    return (
      <PageContainer>
        <PageHeader
          title={t`Visita`}
          back={{ label: t`Visitas`, render: <Link to="/dashboard/visits" /> }}
        />
        <Alert variant="error">
          <AlertTitle>{t`Visita não encontrada`}</AlertTitle>
          <AlertDescription>
            {t`Ela pode ter sido removida ou você não tem acesso a ela.`}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  return <VisitDetailContent key={data.id} visit={data} />
}

function DetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-8 w-80 max-w-full" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-52 w-full rounded-xl" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
        <Skeleton className="h-72 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}

function buildVisitTimeline(visit: VisitDetail): EventTimelineItem[] {
  const items: EventTimelineItem[] = [
    {
      id: 'created',
      title: t`Visita criada`,
      timestamp: visit.createdAt,
      icon: SendIcon,
    },
    {
      id: 'confirmed',
      title: t`Confirmada pelo laboratório`,
      timestamp: visit.confirmedAt,
      icon: CheckIcon,
    },
    {
      id: 'customer-confirmed',
      title: t`Confirmada pelo cliente`,
      timestamp: visit.customerConfirmedAt,
      icon: CircleCheckIcon,
    },
    {
      id: 'cancelled',
      title: t`Visita cancelada`,
      timestamp: visit.cancelledAt,
      description: visit.cancelReason,
      icon: XIcon,
    },
  ]
  return items
    .filter((item) => item.timestamp)
    .sort((a, b) => (b.timestamp ?? '').localeCompare(a.timestamp ?? ''))
}

function VisitDetailContent({ visit }: { visit: VisitDetail }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId } = useDashboardContextState()
  const { data: session } = useSession()
  const actorUserId = session?.user.id ?? null
  const { data: techniciansData } = useRequestTechniciansData({
    activeOrganizationId,
    enabled: Boolean(activeOrganizationId),
  })
  const technicians = techniciansData?.data ?? []

  const [scheduledAt, setScheduledAt] = useState(
    visitDateInputValue(visit.scheduledAt),
  )
  const [technicianId, setTechnicianId] = useState(visit.technicianId ?? '')
  const [cancelReason, setCancelReason] = useState('')
  const [cancelOpen, setCancelOpen] = useState(false)
  const [jobToRemove, setJobToRemove] = useState<VisitDetailJob | null>(null)
  // Set once the action went through: the control that opened its dialog is
  // gone by then (the visit is closed, the row removed), so focus goes to the
  // page header instead of nowhere.
  const cancelled = useRef(false)
  const removed = useRef(false)

  // Add-instrument state — only used when visit is PROPOSED
  const [addAssetId, setAddAssetId] = useState<string>('')
  const [addServiceId, setAddServiceId] = useState<string>('')

  const isProposed = visit.status === 'PROPOSED'
  const isTerminal = isVisitTerminal(visit.status)

  const { data: customerAssetsData } = useNewJobCustomerAssetsData({
    customerId: isProposed ? visit.customerId : null,
    enabled: isProposed,
  })
  const customerAssets = customerAssetsData?.data ?? []

  const selectedAsset = customerAssets.find((a) => String(a.id) === addAssetId)
  const selectedAssetTypeId = selectedAsset?.assetTypeId ?? null

  const { data: servicesData } = useNewJobServicesData({
    assetTypeId: selectedAssetTypeId,
    enabled: isProposed && Boolean(addAssetId),
  })
  const compatibleServices = servicesData?.data ?? []

  async function invalidate() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: visitKeys.detail(visit.id) }),
      queryClient.invalidateQueries({ queryKey: visitKeys.all }),
    ])
  }

  const assignMutation = useMutation({
    mutationFn: async () =>
      calibraApi.visits.assign({
        params: { id: visit.id },
        body: { technicianId },
      }),
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Técnico atribuído`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const rescheduleMutation = useMutation({
    mutationFn: async () =>
      calibraApi.visits.reschedule({
        params: { id: visit.id },
        body: buildVisitRescheduleInput(scheduledAt),
      }),
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Visita reagendada`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const confirmMutation = useMutation({
    mutationFn: async () =>
      calibraApi.visits.confirm({
        params: { id: visit.id },
        body: buildVisitConfirmInput(scheduledAt, technicianId),
      }),
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Visita confirmada`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const cancelMutation = useMutation({
    mutationFn: async () =>
      calibraApi.visits.cancel({
        params: { id: visit.id },
        body: { reason: cancelReason.trim() || null },
      }),
    onSuccess: async () => {
      cancelled.current = true
      setCancelOpen(false)
      await invalidate()
      toast.success(t`Visita cancelada`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const completeMutation = useMutation({
    mutationFn: async () =>
      calibraApi.visits.complete({ params: { id: visit.id } }),
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Visita concluída`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const addJobMutation = useMutation({
    mutationFn: async () => {
      const assetId = parseInt(addAssetId, 10)
      const serviceId = parseInt(addServiceId, 10)
      return calibraApi.visits.addJob({
        params: { id: visit.id },
        body: { assetId, serviceId },
      })
    },
    onSuccess: async () => {
      setAddAssetId('')
      setAddServiceId('')
      await invalidate()
      toast.success(t`Instrumento adicionado à visita`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const removeJobMutation = useMutation({
    mutationFn: async (jobId: number) =>
      calibraApi.visits.removeJob({ params: { id: visit.id, jobId } }),
    onSuccess: async () => {
      removed.current = true
      setJobToRemove(null)
      await invalidate()
      toast.success(t`Instrumento removido da visita`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const acceptRescheduleMutation = useMutation({
    mutationFn: async (input: { requestId: number; acceptedDate: string }) => {
      const payload = buildVisitAcceptRescheduleInput(input.acceptedDate)
      if (!payload) throw new Error(t`Informe a nova data da visita`)
      return calibraApi.visits.acceptRescheduleRequest({
        params: { id: visit.id, requestId: input.requestId },
        body: payload,
      })
    },
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Reagendamento aceito — visita movida para a nova data`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const declineRescheduleMutation = useMutation({
    mutationFn: async (input: { requestId: number; resolutionNote: string }) =>
      calibraApi.visits.declineRescheduleRequest({
        params: { id: visit.id, requestId: input.requestId },
        body: { resolutionNote: input.resolutionNote.trim() || null },
      }),
    onSuccess: async () => {
      await invalidate()
      toast.success(t`Reagendamento recusado — o cliente será notificado`)
    },
    onError: (mutationError: Error) => toast.error(mutationError.message),
  })

  const busy =
    assignMutation.isPending ||
    rescheduleMutation.isPending ||
    confirmMutation.isPending ||
    cancelMutation.isPending ||
    completeMutation.isPending ||
    addJobMutation.isPending ||
    removeJobMutation.isPending ||
    acceptRescheduleMutation.isPending ||
    declineRescheduleMutation.isPending

  const canComplete = VISIT_MACHINE.canTransition(visit.status, 'complete')
  const canConfirm =
    VISIT_MACHINE.canTransition(visit.status, 'confirm', 'CONFIRMED') &&
    visit.status !== 'CONFIRMED'

  const addressText = formatAddress(visit.address)
  const technicianChanged = (visit.technicianId ?? '') !== technicianId
  const dateChanged = visitDateInputValue(visit.scheduledAt) !== scheduledAt
  const pendingReschedule = visit.pendingRescheduleRequest

  const canAddJob =
    isProposed &&
    Boolean(addAssetId) &&
    Boolean(addServiceId) &&
    !Number.isNaN(parseInt(addAssetId, 10)) &&
    !Number.isNaN(parseInt(addServiceId, 10))

  const schedulingHint =
    technicianChanged || dateChanged
      ? dateChanged && technicianChanged
        ? t`Alterações não salvas: data e técnico.`
        : dateChanged
          ? t`Alterações não salvas: data.`
          : t`Alterações não salvas: técnico.`
      : canConfirm && (!scheduledAt || !technicianId)
        ? t`Falta definir a data e o técnico para confirmar.`
        : null

  const dayLabel = formatVisitDay(visit.scheduledAt)
  const jobCount = visit.jobs.length
  // The API notifies the technician (when there is one and it is not the person
  // cancelling) and the customer (when a portal request stands behind the visit).
  const cancelRecipients = visitCancelRecipients(visit, actorUserId)
  const cancelNotice = visitCancelNotice(cancelRecipients)
  const cancelBase = t`${cancelNotice} A visita some da agenda e não pode ser reativada.`
  const removeName = jobToRemove?.assetName ?? t`o instrumento`
  const removeJobCode = jobToRemove?.jobCode
  const cancelJobsNote =
    jobCount === 1
      ? t`A calibração já criada não é removida.`
      : t`As ${jobCount} calibrações já criadas não são removidas.`

  // The one next step of the visit's life: confirm a proposal, then conclude it.
  const primaryAction = canConfirm ? (
    <Button
      disabled={busy || !scheduledAt || !technicianId}
      onClick={() => confirmMutation.mutate()}
    >
      <CheckIcon />
      {t`Confirmar visita`}
    </Button>
  ) : canComplete ? (
    <Button disabled={busy} onClick={() => completeMutation.mutate()}>
      <CircleCheckIcon />
      {t`Concluir visita`}
    </Button>
  ) : undefined

  const sourceRequestId = visit.sourceRequestId ?? ''
  const related: RelatedRecord[] = visit.sourceRequestId
    ? [
        {
          key: 'request',
          kind: 'request',
          title: t`Solicitação #${sourceRequestId}`,
          subtitle: t`Origem desta visita`,
          render: (
            <Link
              to="/dashboard/requests/$id"
              params={{ id: String(visit.sourceRequestId) }}
            />
          ),
        },
      ]
    : []

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{ label: t`Visitas`, render: <Link to="/dashboard/visits" /> }}
        media={<RecordIconTile kind="visit" />}
        title={visit.customerName}
        titleAdornment={
          <>
            <StatusBadge
              tone={VISIT_STATUS.tone(visit.status)}
              description={STATUS_HELP.visit[visit.status]}
            >
              {VISIT_STATUS.label(visit.status)}
            </StatusBadge>
            {visit.customerConfirmedAt && !isTerminal ? (
              <Badge variant="outline">{t`Cliente confirmou`}</Badge>
            ) : null}
          </>
        }
        meta={[
          { icon: CalendarDaysIcon, label: dayLabel },
          visit.technicianName
            ? { icon: UserIcon, label: visit.technicianName }
            : {
                label: t`Sem técnico`,
                tone: isTerminal ? undefined : 'warning',
              },
          ...(addressText ? [{ icon: MapPinIcon, label: addressText }] : []),
        ]}
        primaryAction={primaryAction}
        menuActions={
          isTerminal
            ? []
            : [
                {
                  label: t`Cancelar visita`,
                  destructive: true,
                  disabled: busy,
                  onClick: () => setCancelOpen(true),
                },
              ]
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {pendingReschedule && !isTerminal ? (
            <VisitRescheduleRequestBanner
              request={pendingReschedule}
              currentScheduledAt={visit.scheduledAt}
              busy={busy}
              onAccept={(acceptedDate) =>
                acceptRescheduleMutation.mutate({
                  requestId: pendingReschedule.id,
                  acceptedDate,
                })
              }
              onDecline={(resolutionNote) =>
                declineRescheduleMutation.mutateAsync({
                  requestId: pendingReschedule.id,
                  resolutionNote,
                })
              }
            />
          ) : null}

          {!isTerminal ? (
            <Card>
              <CardHeader>
                <CardTitle render={<h2 />}>{t`Agendamento`}</CardTitle>
                <CardDescription>
                  {isProposed
                    ? t`Defina a data e o técnico para confirmar a visita.`
                    : t`Reagende ou troque o técnico; o cliente é avisado da mudança.`}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <Field label={t`Data da visita`}>
                  <Input
                    type="date"
                    value={scheduledAt}
                    onChange={(event) => setScheduledAt(event.target.value)}
                  />
                </Field>
                <Field label={t`Técnico`}>
                  <Select
                    value={technicianId || 'unassigned'}
                    onValueChange={(value) =>
                      setTechnicianId(
                        !value || value === 'unassigned' ? '' : value,
                      )
                    }
                  >
                    <SelectTrigger>
                      <span>
                        {technicianId
                          ? technicians.find(
                              (technician) => technician.id === technicianId,
                            )?.name || t`Selecione`
                          : t`A definir`}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unassigned">{t`A definir`}</SelectItem>
                      {technicians.map((technician) => (
                        <SelectItem key={technician.id} value={technician.id}>
                          {technician.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </CardContent>
              <CardFooter className="flex flex-wrap items-center justify-end gap-3">
                {schedulingHint ? (
                  <p className="min-w-0 flex-1 text-muted-foreground text-sm">
                    {schedulingHint}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="outline"
                    disabled={busy || !technicianId || !technicianChanged}
                    onClick={() => assignMutation.mutate()}
                  >
                    {visit.technicianId
                      ? t`Reatribuir técnico`
                      : t`Atribuir técnico`}
                  </Button>
                  <Button
                    variant="outline"
                    disabled={busy || !scheduledAt || !dateChanged}
                    onClick={() => rescheduleMutation.mutate()}
                  >
                    {t`Reagendar`}
                  </Button>
                </div>
              </CardFooter>
            </Card>
          ) : visit.status === 'CANCELLED' && visit.cancelReason ? (
            <Alert variant="info">
              <AlertTitle>{t`Visita cancelada`}</AlertTitle>
              <AlertDescription>{visit.cancelReason}</AlertDescription>
            </Alert>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle render={<h2 />}>
                {t`Instrumentos`}{' '}
                <span className="font-normal text-muted-foreground tabular-nums">
                  {jobCount}
                </span>
              </CardTitle>
              <CardDescription>
                {t`Cada instrumento é uma calibração, executada no local do cliente.`}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {jobCount === 0 ? (
                <div className="rounded-xl border bg-card">
                  <EmptyState
                    size="sm"
                    icon={CalibrationIcon}
                    title={t`Nenhum instrumento nesta visita`}
                    description={
                      isProposed
                        ? t`Adicione os instrumentos que o técnico vai calibrar no local.`
                        : t`Esta visita não tem calibrações vinculadas.`
                    }
                  />
                </div>
              ) : (
                <ul className="flex flex-col divide-y overflow-hidden rounded-xl border">
                  {visit.jobs.map((job) => (
                    <VisitJobRow
                      key={job.jobId}
                      job={job}
                      isProposed={isProposed}
                      busy={busy}
                      onRemove={() => setJobToRemove(job)}
                    />
                  ))}
                </ul>
              )}

              {isProposed ? (
                <div className="flex flex-col gap-3 rounded-xl border bg-muted/40 p-4">
                  <p className="font-medium text-sm">{t`Adicionar instrumento`}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t`Instrumento`}>
                      <Select
                        value={addAssetId || 'none'}
                        onValueChange={(value) => {
                          setAddAssetId(!value || value === 'none' ? '' : value)
                          setAddServiceId('')
                        }}
                      >
                        <SelectTrigger>
                          <span>
                            {addAssetId
                              ? customerAssets.find(
                                  (a) => String(a.id) === addAssetId,
                                )?.name || t`Selecione`
                              : t`Selecione`}
                          </span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t`Selecione`}</SelectItem>
                          {customerAssets.map((a) => (
                            <SelectItem key={a.id} value={String(a.id)}>
                              {a.name} ({a.tag})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                    <Field label={t`Serviço`}>
                      <Select
                        value={addServiceId || 'none'}
                        onValueChange={(value) =>
                          setAddServiceId(
                            !value || value === 'none' ? '' : value,
                          )
                        }
                        disabled={!addAssetId}
                      >
                        <SelectTrigger>
                          <span>
                            {addServiceId
                              ? compatibleServices.find(
                                  (s) => String(s.id) === addServiceId,
                                )?.name || t`Selecione`
                              : t`Selecione`}
                          </span>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{t`Selecione`}</SelectItem>
                          {compatibleServices.map((s) => (
                            <SelectItem key={s.id} value={String(s.id)}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>
                  </div>
                  <div>
                    <Button
                      variant="outline"
                      disabled={busy || !canAddJob}
                      onClick={() => addJobMutation.mutate()}
                    >
                      <PlusIcon />
                      {t`Adicionar instrumento`}
                    </Button>
                  </div>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title={t`Detalhes`}>
            <DetailsList>
              <DetailsItem label={t`Data`}>{dayLabel}</DetailsItem>
              <DetailsItem label={t`Técnico`}>
                {visit.technicianName}
              </DetailsItem>
              <DetailsItem label={t`Cliente`}>
                <Link
                  to="/dashboard/clients/$id/overview"
                  params={{ id: String(visit.customerId) }}
                  className="hover:underline"
                >
                  {visit.customerName}
                </Link>
              </DetailsItem>
              <DetailsItem label={t`Endereço`}>{addressText}</DetailsItem>
              <DetailsItem label={t`Observações`}>{visit.notes}</DetailsItem>
            </DetailsList>
          </DetailsSection>

          <RelatedRecords records={related} title={t`Origem`} />

          <DetailsSection title={t`Histórico`}>
            <div className="rounded-xl border bg-card p-4 shadow-xs/5">
              <EventTimeline
                items={buildVisitTimeline(visit)}
                compact
                emptyMessage={t`Nenhum evento registrado`}
              />
            </div>
          </DetailsSection>
        </aside>
      </div>

      <ConfirmActionDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title={t`Cancelar a visita de ${dayLabel}?`}
        description={
          jobCount > 0 ? `${cancelBase} ${cancelJobsNote}` : cancelBase
        }
        confirmLabel={t`Cancelar visita`}
        destructive
        pending={cancelMutation.isPending}
        finalFocus={() => (cancelled.current ? pageHeaderFocusTarget() : true)}
        onConfirm={() => cancelMutation.mutate()}
      >
        <Field
          label={t`Motivo do cancelamento`}
          description={
            cancelRecipients.length > 0
              ? t`Opcional. Vai na mensagem de aviso e fica registrado na visita.`
              : t`Opcional. Fica registrado na visita.`
          }
        >
          <Textarea
            placeholder={t`Ex.: cliente pediu para adiar a manutenção da planta.`}
            value={cancelReason}
            onChange={(event) => setCancelReason(event.target.value)}
          />
        </Field>
      </ConfirmActionDialog>

      <ConfirmActionDialog
        open={jobToRemove !== null}
        onOpenChange={(open) => {
          if (!open) setJobToRemove(null)
        }}
        title={t`Remover ${removeName} da visita?`}
        description={
          <Trans>
            A calibração <span className="font-mono">{removeJobCode}</span> é
            cancelada e deixa de fazer parte desta visita. O registro continua
            no histórico do instrumento.
          </Trans>
        }
        confirmLabel={t`Remover instrumento`}
        destructive
        pending={removeJobMutation.isPending}
        finalFocus={() => (removed.current ? pageHeaderFocusTarget() : true)}
        onConfirm={() => {
          if (jobToRemove) {
            removed.current = false
            removeJobMutation.mutate(jobToRemove.jobId)
          }
        }}
      />
    </PageContainer>
  )
}

function preferredWindowLabel(window: VisitReschedulePreferredWindow) {
  const when = formatInstant(`${window.date}T12:00:00`, 'date-time')
  const period = preferredPeriodLabel(window.period).toLowerCase()
  const note = window.note
  return note ? t`${when} (${period}) — ${note}` : t`${when} (${period})`
}

/**
 * Pending customer reschedule request. "Aceitar" moves the visit to the
 * chosen date (prefilled with the first preferred window) and closes the
 * request; "Recusar" keeps the date and sends the reason back to the customer.
 */
export function VisitRescheduleRequestBanner({
  request,
  currentScheduledAt,
  busy,
  onAccept,
  onDecline,
}: {
  request: VisitPendingRescheduleRequest
  currentScheduledAt: string | null
  busy: boolean
  onAccept: (scheduledAt: string) => void
  /** Resolves when the decline went through; a rejection keeps the dialog open. */
  onDecline: (resolutionNote: string) => void | Promise<unknown>
}) {
  const firstWindow = request.preferredWindows[0]
  const [acceptDate, setAcceptDate] = useState(
    firstWindow?.date ?? visitDateInputValue(currentScheduledAt),
  )
  const [declineNote, setDeclineNote] = useState('')
  const [declineOpen, setDeclineOpen] = useState(false)
  const [declining, setDeclining] = useState(false)

  async function confirmDecline() {
    setDeclining(true)
    try {
      await onDecline(declineNote)
      setDeclineOpen(false)
      // The request is resolved, so this banner (and its button) is going
      // away: park focus on the page header.
      const target = pageHeaderFocusTarget()
      if (target !== true) target.focus()
    } catch {
      // The caller reports the error; the dialog stays open with the note.
    } finally {
      setDeclining(false)
    }
  }

  return (
    <Alert variant="warning">
      <AlertTitle>{t`Cliente solicitou reagendamento`}</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <p>
          {request.requestedByName ? `${request.requestedByName} · ` : ''}
          {formatInstant(request.createdAt, 'date-time')}
          {request.reason ? ` — ${request.reason}` : ''}
        </p>
        {request.preferredWindows.length > 0 ? (
          <p>
            {t`Janelas preferidas:`}{' '}
            {request.preferredWindows.map(preferredWindowLabel).join(' · ')}
          </p>
        ) : null}

        <div className="flex flex-wrap items-end gap-2">
          <Field label={t`Nova data`} className="w-44">
            <Input
              id={`reschedule-accept-date-${request.id}`}
              type="date"
              value={acceptDate}
              onChange={(event) => setAcceptDate(event.target.value)}
              className="bg-background"
            />
          </Field>
          <Button
            disabled={busy || !acceptDate}
            onClick={() => onAccept(acceptDate)}
          >
            {t`Aceitar e reagendar`}
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setDeclineOpen(true)}
          >
            {t`Recusar`}
          </Button>
        </div>
      </AlertDescription>

      <ConfirmActionDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title={t`Recusar reagendamento?`}
        description={t`A visita continua na data atual e o cliente será notificado com o motivo abaixo.`}
        confirmLabel={t`Recusar reagendamento`}
        pending={declining}
        onConfirm={() => void confirmDecline()}
      >
        <Field label={t`Motivo da recusa`} description={t`Opcional.`}>
          <Textarea
            placeholder={t`Ex.: o técnico não tem outra data nesta semana.`}
            value={declineNote}
            onChange={(event) => setDeclineNote(event.target.value)}
          />
        </Field>
      </ConfirmActionDialog>
    </Alert>
  )
}

function VisitJobRow({
  job,
  isProposed,
  busy,
  onRemove,
}: {
  job: VisitDetailJob
  isProposed: boolean
  busy: boolean
  onRemove: () => void
}) {
  const isDraft = job.status === 'DRAFT'
  const assetName = job.assetName
  const status = JOB_STATUS.parse(job.status)

  return (
    <li className="flex items-center">
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: String(job.jobId) }}
        className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-accent/50 focus-visible:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span
          aria-hidden
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-primary"
        >
          <CalibrationIcon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium text-sm">
            {job.assetName}{' '}
            <span className="font-mono font-normal text-muted-foreground text-xs">
              {job.assetTag}
            </span>
          </span>
          <span className="font-mono text-muted-foreground text-xs">
            {job.jobCode}
          </span>
        </span>
        <StatusBadge tone={status ? JOB_STATUS.tone(status) : 'neutral'}>
          {status ? JOB_STATUS.label(status) : job.status}
        </StatusBadge>
        <ChevronRightIcon
          aria-hidden
          className="size-4 shrink-0 text-muted-foreground"
        />
      </Link>
      {isProposed && isDraft ? (
        <Button
          variant="ghost"
          size="icon"
          className="mx-2 shrink-0 text-muted-foreground hover:text-destructive-foreground"
          disabled={busy}
          onClick={onRemove}
          aria-label={t`Remover ${assetName} da visita`}
        >
          <XIcon />
        </Button>
      ) : null}
    </li>
  )
}
