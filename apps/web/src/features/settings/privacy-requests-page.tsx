import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlusIcon, ShieldAlertIcon } from 'lucide-react'
import type {
  DataSubject,
  DataSubjectRequest,
  DataSubjectRequestDetail,
} from '@calibra-facil/contracts'
import {
  DATA_SUBJECT_REQUEST_KINDS,
  type DataSubjectRequestKind,
} from '@calibra-facil/shared/country/privacy-vocabulary'
import { formatInstant } from '@calibra-facil/shared/format'
import { toast } from '@calibra-facil/ui/toast-facade'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'

import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { LegalHoldDialog } from '@/shared/privacy/legal-hold-dialog'
import { ReleaseHoldDialog } from '@/shared/privacy/release-hold-dialog'
import { saveTextFile } from '@/shared/privacy/download'
import {
  keptReasonLabel,
  recordLabel,
  requestChannelLabel,
  requestKindLabel,
  requestStatusLabel,
} from '@/shared/privacy/labels'
import { calibraApi } from '@/utils/api'

import { settingsKeys } from './keys'
import { usePrivacyRequestData, usePrivacyRequestsData } from './queries'
import {
  RowList,
  SettingsEmpty,
  SettingsLoadError,
  SettingsPage,
  SettingsRow,
  SettingsSection,
} from './settings-page'

const PAGE_TITLE = msg`Pedidos de titulares`
const PAGE_DESCRIPTION = msg`Pedidos de acesso, portabilidade e eliminação de dados pessoais de contatos e usuários do portal, com o prazo de resposta do país e o registro do que foi feito.`

const CHANNELS = ['email', 'portal', 'phone', 'letter', 'in_person'] as const
type Channel = (typeof CHANNELS)[number]

function requestTitle(kind: DataSubjectRequestKind): string {
  switch (kind) {
    case 'access':
      return t`Pedido de acesso`
    case 'export':
      return t`Pedido de portabilidade`
    case 'erasure':
      return t`Pedido de eliminação`
  }
}

function subjectKey(subject: DataSubject): string {
  return `${subject.subjectKind}:${subject.subjectId}`
}

function subjectName(subject: DataSubject): string {
  if (subject.anonymised && !subject.name) return t`Titular anonimizado`
  const name = subject.name ?? subject.email ?? `#${subject.subjectId}`
  return subject.customerName ? `${name} · ${subject.customerName}` : name
}

function statusBadge(request: DataSubjectRequest, now: Date) {
  if (request.status === 'completed') {
    return (
      <StatusBadge tone="ok">{requestStatusLabel('completed')}</StatusBadge>
    )
  }
  if (request.status === 'rejected') {
    return (
      <StatusBadge tone="neutral">{requestStatusLabel('rejected')}</StatusBadge>
    )
  }
  if (new Date(request.dueAt) < now) {
    return <StatusBadge tone="critical">{t`Prazo vencido`}</StatusBadge>
  }
  return (
    <StatusBadge tone="warning">{requestStatusLabel('received')}</StatusBadge>
  )
}

function NewRequestDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [kind, setKind] = useState<DataSubjectRequestKind>('access')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState<DataSubject | null>(null)
  const [channel, setChannel] = useState<Channel>('email')
  const [notes, setNotes] = useState('')
  const [subjectError, setSubjectError] = useState<string | null>(null)
  const search = useQuery({
    queryKey: settingsKeys.privacySubjects(query.trim()),
    queryFn: async () =>
      (await calibraApi.privacy.subjects({ query: { q: query.trim() } }))
        .subjects,
    enabled: query.trim().length >= 2 && subject === null,
  })
  const candidates = subject === null ? (search.data ?? []) : [subject]
  const create = useMutation({
    mutationFn: (picked: DataSubject) =>
      calibraApi.privacy.createRequest({
        body: {
          kind,
          subjectKind: picked.subjectKind,
          subjectId: picked.subjectId,
          channel,
          notes: notes.trim() === '' ? null : notes,
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: settingsKeys.privacyRequests,
      })
      toast.success(t`Pedido registrado`)
      onClose()
    },
    onError: (failure) => toast.error(failure.message),
  })
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault()
            if (!subject) {
              setSubjectError(t`Escolha o titular do pedido.`)
              document.getElementById('request-subject')?.focus()
              return
            }
            create.mutate(subject)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t`Novo pedido de titular`}</DialogTitle>
            <DialogDescription>
              {t`Registre o pedido quando ele chega. O prazo de resposta começa a contar agora.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-5">
            <Field>
              <FieldLabel htmlFor="request-kind">{t`Tipo de pedido`}</FieldLabel>
              <Select
                value={kind}
                onValueChange={(value) => {
                  const next = DATA_SUBJECT_REQUEST_KINDS.find(
                    (candidate) => candidate === value,
                  )
                  if (next) setKind(next)
                }}
              >
                <SelectTrigger id="request-kind">
                  {requestKindLabel(kind)}
                </SelectTrigger>
                <SelectContent>
                  {DATA_SUBJECT_REQUEST_KINDS.map((candidate) => (
                    <SelectItem key={candidate} value={candidate}>
                      {requestKindLabel(candidate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="request-subject">{t`Titular`}</FieldLabel>
              <Combobox
                value={subject ? subjectKey(subject) : ''}
                filter={null}
                onValueChange={(next) => {
                  const match = candidates.find(
                    (candidate) => subjectKey(candidate) === next,
                  )
                  setSubject(match ?? null)
                  setSubjectError(null)
                }}
              >
                <ComboboxInput
                  id="request-subject"
                  placeholder={t`Nome ou e-mail`}
                  autoComplete="off"
                  value={subject ? subjectName(subject) : query}
                  aria-invalid={subjectError !== null || undefined}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setSubject(null)
                    setSubjectError(null)
                  }}
                  showClear={subject !== null}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {search.isFetching
                      ? t`Buscando…`
                      : t`Nenhum titular encontrado.`}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {candidates.map((candidate) => (
                      <ComboboxItem
                        key={subjectKey(candidate)}
                        value={subjectKey(candidate)}
                      >
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate font-medium">
                            {subjectName(candidate)}
                          </span>
                          <span className="truncate text-muted-foreground text-xs">
                            {candidate.subjectKind === 'portal_user'
                              ? t`Usuário do portal`
                              : t`Contato`}
                            {candidate.email ? ` · ${candidate.email}` : ''}
                          </span>
                        </span>
                      </ComboboxItem>
                    ))}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
              <FieldDescription>
                {t`Contatos dos clientes e usuários do portal deste laboratório.`}
              </FieldDescription>
              {subjectError ? <FieldError>{subjectError}</FieldError> : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="request-channel">{t`Recebido por`}</FieldLabel>
              <Select
                value={channel}
                onValueChange={(value) => {
                  const next = CHANNELS.find((candidate) => candidate === value)
                  if (next) setChannel(next)
                }}
              >
                <SelectTrigger id="request-channel">
                  {requestChannelLabel(channel)}
                </SelectTrigger>
                <SelectContent>
                  {CHANNELS.map((candidate) => (
                    <SelectItem key={candidate} value={candidate}>
                      {requestChannelLabel(candidate)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="request-notes">{t`Observações`}</FieldLabel>
              <Textarea
                id="request-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Field>
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t`Registrar pedido`}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  )
}

function PlanList({
  detail,
  onReleaseHold,
}: {
  detail: DataSubjectRequestDetail
  onReleaseHold?: (holdId: number) => void
}) {
  const plan = detail.outcome
    ? { erase: detail.outcome.erased, keep: detail.outcome.kept }
    : detail.plan
  const done = detail.outcome !== null
  return (
    <div className="flex flex-col gap-3 text-sm">
      {detail.plan.holds.length > 0 && !done ? (
        <Alert variant="warning">
          <ShieldAlertIcon aria-hidden />
          <AlertTitle>{t`Retenção legal ativa`}</AlertTitle>
          <AlertDescription>
            <ul className="flex flex-col gap-2">
              {detail.plan.holds.map((hold) => (
                <li
                  key={hold.id}
                  className="flex flex-wrap items-center justify-between gap-2"
                >
                  <span>{hold.reason}</span>
                  {onReleaseHold ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onReleaseHold(hold.id)}
                    >
                      {t`Liberar`}
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      ) : null}
      {detail.kind === 'erasure' ? (
        <div>
          <p className="font-medium">
            {done
              ? t`Anonimizado ou removido`
              : t`Será anonimizado ou removido`}
          </p>
          {plan.erase.length === 0 ? (
            <p className="text-muted-foreground">{t`Nada.`}</p>
          ) : (
            <ul className="list-disc ps-5">
              {plan.erase.map((item) => (
                <li key={item.record}>
                  {recordLabel(item.record)} ({item.count})
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {plan.keep.length > 0 ? (
        <div>
          <p className="font-medium">{done ? t`Mantido` : t`Será mantido`}</p>
          <ul className="list-disc ps-5">
            {plan.keep.map((item) => (
              <li key={`${item.record}:${item.reason}`}>
                {recordLabel(item.record)} ({item.count}):{' '}
                <span className="text-muted-foreground">
                  {keptReasonLabel(item.reason)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}

function RequestDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const queryClient = useQueryClient()
  const detail = usePrivacyRequestData(id)
  const [rejecting, setRejecting] = useState(false)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [holding, setHolding] = useState(false)
  const [releasingHoldId, setReleasingHoldId] = useState<number | null>(null)
  const refresh = () => {
    void queryClient.invalidateQueries({
      queryKey: settingsKeys.privacyRequests,
    })
    void queryClient.invalidateQueries({ queryKey: settingsKeys.legalHolds })
  }
  const complete = useMutation({
    mutationFn: () => calibraApi.privacy.completeRequest({ params: { id } }),
    onSuccess: () => {
      refresh()
      setConfirming(false)
      toast.success(t`Pedido concluído`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const reject = useMutation({
    mutationFn: () =>
      calibraApi.privacy.rejectRequest({ params: { id }, body: { reason } }),
    onSuccess: () => {
      refresh()
      setRejecting(false)
      toast.success(t`Pedido recusado`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const exportData = useMutation({
    mutationFn: async (format: 'json' | 'html') => {
      const result = await calibraApi.privacy.requestExport({ params: { id } })
      if (format === 'json') {
        saveTextFile(
          `${result.fileName}.json`,
          JSON.stringify(result.json, null, 2),
          'application/json',
        )
      } else {
        saveTextFile(`${result.fileName}.html`, result.html, 'text/html')
      }
    },
    onError: (failure) => toast.error(failure.message),
  })
  const hold = useMutation({
    mutationFn: (holdReason: string) => {
      const data = detail.data
      if (!data) throw new Error('request not loaded')
      return calibraApi.privacy.placeLegalHold({
        body: {
          subjectKind: data.subject.subjectKind,
          subjectId: data.subject.subjectId,
          reason: holdReason,
        },
      })
    },
    onSuccess: () => {
      refresh()
      setHolding(false)
      toast.success(t`Retenção legal registrada`)
    },
    onError: (failure) => toast.error(failure.message),
  })
  const data = detail.data
  const open = data?.status === 'received'
  const receivedAt = data
    ? formatInstant(new Date(data.receivedAt), 'date')
    : ''
  const dueAt = data ? formatInstant(new Date(data.dueAt), 'date') : ''
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogPopup className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {data ? requestTitle(data.kind) : t`Pedido`}
          </DialogTitle>
          <DialogDescription>
            {data
              ? `${subjectName(data.subject)} · ${t`recebido em ${receivedAt}`} · ${t`prazo ${dueAt}`}`
              : null}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {detail.isLoading || !data ? (
            <Skeleton className="h-40 rounded-xl" />
          ) : (
            <div className="flex flex-col gap-4">
              {data.notes ? (
                <p className="whitespace-pre-wrap text-sm">{data.notes}</p>
              ) : null}
              {data.rejectionReason ? (
                <Alert variant="info">
                  <AlertTitle>{t`Motivo da recusa`}</AlertTitle>
                  <AlertDescription>{data.rejectionReason}</AlertDescription>
                </Alert>
              ) : null}
              <PlanList
                detail={data}
                onReleaseHold={open ? setReleasingHoldId : undefined}
              />
              {data.subject.anonymised ? null : (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={exportData.isPending}
                    onClick={() => exportData.mutate('json')}
                  >
                    {t`Exportar JSON`}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={exportData.isPending}
                    onClick={() => exportData.mutate('html')}
                  >
                    {t`Exportar HTML`}
                  </Button>
                </div>
              )}
              {rejecting ? (
                <Field
                  label={t`Motivo da recusa`}
                  description={t`O motivo fica no registro do pedido e pode ser informado ao titular.`}
                  error={reasonError}
                >
                  <Textarea
                    id="reject-reason"
                    value={reason}
                    onChange={(event) => {
                      setReason(event.target.value)
                      setReasonError(null)
                    }}
                  />
                </Field>
              ) : null}
            </div>
          )}
        </DialogPanel>
        <DialogFooter>
          {open && data && data.plan.holds.length === 0 ? (
            <Button
              variant="ghost"
              disabled={hold.isPending}
              onClick={() => setHolding(true)}
              className="sm:me-auto"
            >
              {t`Colocar retenção legal`}
            </Button>
          ) : null}
          {open && rejecting ? (
            <Button
              variant="outline"
              loading={reject.isPending}
              onClick={() => {
                if (reason.trim().length < 3) {
                  setReasonError(t`Explique o motivo da recusa.`)
                  return
                }
                reject.mutate()
              }}
            >
              {t`Confirmar recusa`}
            </Button>
          ) : open ? (
            <Button variant="outline" onClick={() => setRejecting(true)}>
              {t`Recusar`}
            </Button>
          ) : null}
          {open && data ? (
            <Button
              variant={data.kind === 'erasure' ? 'destructive' : 'default'}
              disabled={data.kind === 'erasure' && data.plan.holds.length > 0}
              onClick={() => setConfirming(true)}
            >
              {data.kind === 'erasure' ? t`Anonimizar e concluir` : t`Concluir`}
            </Button>
          ) : null}
        </DialogFooter>
        {holding && data ? (
          <LegalHoldDialog
            subjectLabel={subjectName(data.subject)}
            pending={hold.isPending}
            onSubmit={(holdReason) => hold.mutate(holdReason)}
            onClose={() => setHolding(false)}
          />
        ) : null}
        {releasingHoldId !== null ? (
          <ReleaseHoldDialog
            key={releasingHoldId}
            holdId={releasingHoldId}
            onReleased={refresh}
            onClose={() => setReleasingHoldId(null)}
          />
        ) : null}
        <ConfirmActionDialog
          open={confirming}
          onOpenChange={(next) => setConfirming(next)}
          title={
            data?.kind === 'erasure'
              ? t`Anonimizar os dados do titular?`
              : t`Concluir o pedido?`
          }
          description={
            data?.kind === 'erasure'
              ? t`Os dados listados são anonimizados ou removidos e não podem ser recuperados. Os registros mantidos continuam, pelo motivo indicado.`
              : t`Envie a exportação ao titular antes de concluir. A conclusão fica registrada na trilha de auditoria.`
          }
          confirmLabel={data?.kind === 'erasure' ? t`Anonimizar` : t`Concluir`}
          destructive={data?.kind === 'erasure'}
          pending={complete.isPending}
          onConfirm={() => complete.mutate()}
        />
      </DialogPopup>
    </Dialog>
  )
}

export function PrivacyRequestsSettingsPage() {
  const requests = usePrivacyRequestsData()
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const now = new Date()
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
      primaryAction={
        <Button onClick={() => setCreating(true)}>
          <PlusIcon aria-hidden />
          {t`Novo pedido`}
        </Button>
      }
    >
      <SettingsSection
        id="pedidos"
        title={t`Pedidos`}
        description={t`Certificados, documentos fiscais emitidos e a trilha de auditoria nunca são apagados: o pedido mostra o que é mantido e por quê.`}
      >
        {requests.isLoading ? (
          <Skeleton className="h-32 rounded-xl" />
        ) : requests.error ? (
          <SettingsLoadError
            error={requests.error}
            what={t`os pedidos de titulares`}
            onRetry={() => void requests.refetch()}
            retrying={requests.isFetching}
          />
        ) : (requests.data ?? []).length === 0 ? (
          <SettingsEmpty
            title={t`Nenhum pedido`}
            description={t`Registre aqui cada pedido de acesso, portabilidade ou eliminação que um contato ou usuário do portal fizer.`}
            actions={
              <Button variant="outline" onClick={() => setCreating(true)}>
                {t`Novo pedido`}
              </Button>
            }
          />
        ) : (
          <RowList aria-label={t`Pedidos de titulares`}>
            {(requests.data ?? []).map((request) => {
              const dueAt = formatInstant(new Date(request.dueAt), 'date')
              return (
                <SettingsRow
                  key={request.id}
                  title={`${requestKindLabel(request.kind)}: ${subjectName(request.subject)}`}
                  badges={statusBadge(request, now)}
                  subtitle={`${requestChannelLabel(request.channel)} · ${t`prazo ${dueAt}`}`}
                  actions={
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setOpenId(request.id)}
                    >
                      {t`Abrir`}
                    </Button>
                  }
                />
              )
            })}
          </RowList>
        )}
      </SettingsSection>
      {creating ? (
        <NewRequestDialog onClose={() => setCreating(false)} />
      ) : null}
      {openId ? (
        <RequestDialog
          key={openId}
          id={openId}
          onClose={() => setOpenId(null)}
        />
      ) : null}
    </SettingsPage>
  )
}
