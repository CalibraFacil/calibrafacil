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
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'

import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { LegalHoldDialog } from '@/shared/privacy/legal-hold-dialog'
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

function subjectName(subject: DataSubject): string {
  if (subject.anonymised && !subject.name) return t`Titular anonimizado`
  const name = subject.name ?? subject.email ?? `#${subject.subjectId}`
  return subject.customerName ? `${name} · ${subject.customerName}` : name
}

function statusBadge(request: DataSubjectRequest, now: Date) {
  if (request.status === 'completed') {
    return <Badge variant="success">{requestStatusLabel('completed')}</Badge>
  }
  if (request.status === 'rejected') {
    return <Badge variant="outline">{requestStatusLabel('rejected')}</Badge>
  }
  if (new Date(request.dueAt) < now) {
    return <Badge variant="error">{t`Prazo vencido`}</Badge>
  }
  return <Badge variant="warning">{requestStatusLabel('received')}</Badge>
}

function NewRequestDialog({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient()
  const [kind, setKind] = useState<DataSubjectRequestKind>('access')
  const [query, setQuery] = useState('')
  const [subject, setSubject] = useState<DataSubject | null>(null)
  const [channel, setChannel] = useState<Channel>('email')
  const [notes, setNotes] = useState('')
  const search = useQuery({
    queryKey: settingsKeys.privacySubjects(query.trim()),
    queryFn: async () =>
      (await calibraApi.privacy.subjects({ query: { q: query.trim() } }))
        .subjects,
    enabled: query.trim().length >= 2 && subject === null,
  })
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
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!subject) {
              toast.error(t`Escolha o titular do pedido.`)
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
          <div className="flex flex-col gap-5 py-4">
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
              {subject ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm">
                  <span className="min-w-0 truncate">
                    {subjectName(subject)}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSubject(null)}
                  >
                    {t`Trocar`}
                  </Button>
                </div>
              ) : (
                <>
                  <Input
                    id="request-subject"
                    placeholder={t`Nome ou e-mail`}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                  <FieldDescription>
                    {t`Contatos dos clientes e usuários do portal deste laboratório.`}
                  </FieldDescription>
                  {(search.data ?? []).length > 0 ? (
                    <ul className="mt-2 divide-y overflow-hidden rounded-lg border">
                      {(search.data ?? []).map((candidate) => (
                        <li
                          key={`${candidate.subjectKind}:${candidate.subjectId}`}
                        >
                          <button
                            type="button"
                            className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent"
                            onClick={() => setSubject(candidate)}
                          >
                            <span className="font-medium">
                              {subjectName(candidate)}
                            </span>
                            <span className="text-muted-foreground text-xs">
                              {candidate.subjectKind === 'portal_user'
                                ? t`Usuário do portal`
                                : t`Contato`}
                              {candidate.email ? ` · ${candidate.email}` : ''}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </>
              )}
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
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t`Cancelar`}
            </Button>
            <Button type="submit" loading={create.isPending}>
              {t`Registrar pedido`}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PlanList({ detail }: { detail: DataSubjectRequestDetail }) {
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
            {detail.plan.holds.map((hold) => hold.reason).join(' · ')}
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
            <ul className="list-disc pl-5">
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
          <ul className="list-disc pl-5">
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
  const [confirming, setConfirming] = useState(false)
  const [holding, setHolding] = useState(false)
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
      <DialogContent className="sm:max-w-xl">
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
        {detail.isLoading || !data ? (
          <Skeleton className="h-40 rounded-xl" />
        ) : (
          <div className="flex flex-col gap-4 py-2">
            {data.notes ? (
              <p className="whitespace-pre-wrap text-sm">{data.notes}</p>
            ) : null}
            {data.rejectionReason ? (
              <Alert variant="info">
                <AlertTitle>{t`Motivo da recusa`}</AlertTitle>
                <AlertDescription>{data.rejectionReason}</AlertDescription>
              </Alert>
            ) : null}
            <PlanList detail={data} />
            {rejecting ? (
              <Field>
                <FieldLabel htmlFor="reject-reason">{t`Motivo da recusa`}</FieldLabel>
                <Textarea
                  id="reject-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                />
                <FieldDescription>
                  {t`O motivo fica no registro do pedido e pode ser informado ao titular.`}
                </FieldDescription>
              </Field>
            ) : null}
          </div>
        )}
        <DialogFooter className="flex-wrap">
          {data && !data.subject.anonymised ? (
            <>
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
            </>
          ) : null}
          {open && data && data.plan.holds.length === 0 ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={hold.isPending}
              onClick={() => setHolding(true)}
            >
              {t`Colocar retenção legal`}
            </Button>
          ) : null}
          {open && rejecting ? (
            <Button
              variant="outline"
              size="sm"
              loading={reject.isPending}
              onClick={() => {
                if (reason.trim().length < 3) {
                  toast.error(t`Explique o motivo da recusa.`)
                  return
                }
                reject.mutate()
              }}
            >
              {t`Confirmar recusa`}
            </Button>
          ) : open ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRejecting(true)}
            >
              {t`Recusar`}
            </Button>
          ) : null}
          {open && data ? (
            <Button
              size="sm"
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
      </DialogContent>
    </Dialog>
  )
}

export function PrivacyRequestsSettingsPage() {
  const requests = usePrivacyRequestsData()
  const [creating, setCreating] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const now = new Date()
  const addButton = (
    <Button size="sm" onClick={() => setCreating(true)}>
      <PlusIcon aria-hidden />
      {t`Novo pedido`}
    </Button>
  )
  return (
    <SettingsPage
      title={i18n._(PAGE_TITLE)}
      description={i18n._(PAGE_DESCRIPTION)}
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
            actions={addButton}
          />
        ) : (
          <>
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
                        variant="ghost"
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
            <div>{addButton}</div>
          </>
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
