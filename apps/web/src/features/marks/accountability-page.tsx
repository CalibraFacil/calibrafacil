import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckIcon, CopyIcon, DownloadIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { MARK_ACCOUNTABILITY_STATUS } from '@calibra-facil/shared/mark-labels'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import type {
  MarkAccountabilityDetailDto,
  MarkAccountabilityItemDto,
} from '@calibra-facil/contracts'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { toast } from '@calibra-facil/ui/toast-facade'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { useIsLabManager } from '@/hooks/use-current-role'
import { calibraApi } from '@/utils/api'

import {
  accountabilityFieldLabel,
  authorityActionWord,
  formatDay,
  markEventLabel,
  markTypeLabel,
  missingReasonLabel,
} from './display'
import { markKeys } from './keys'
import { MarksLayout } from './marks-layout'
import { useAccountabilityItem, useAccountabilityList } from './queries'

function CopyValue({ value }: { value: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      size="icon-sm"
      variant="ghost"
      aria-label={t`Copiar`}
      onClick={() => {
        void navigator.clipboard.writeText(value)
        setCopied(true)
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}

function Queue({
  items,
  current,
  onPick,
}: {
  items: MarkAccountabilityItemDto[]
  current: string | null
  onPick: (publicId: string) => void
}) {
  const groups = [
    {
      key: 'overdue',
      title: t`Atrasados`,
      rows: items.filter((item) => item.status === 'pending' && item.overdue),
    },
    {
      key: 'pending',
      title: t`A lançar`,
      rows: items.filter((item) => item.status === 'pending' && !item.overdue),
    },
    {
      key: 'done',
      title: t`Lançados e dispensados`,
      rows: items.filter((item) => item.status !== 'pending'),
    },
  ]
  return (
    <Card className="overflow-hidden p-0">
      {groups.map((group) =>
        group.rows.length === 0 ? null : (
          <div key={group.key}>
            <div className="border-b bg-muted/40 px-4 py-2 font-medium text-xs">
              {group.title}
            </div>
            {group.rows.map((item) => {
              const due = item.dueOn ? formatDay(item.dueOn) : '—'
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPick(item.publicId)}
                  aria-current={current === item.publicId ? 'true' : undefined}
                  className="flex w-full items-center gap-3 border-b px-4 py-2.5 text-start outline-none transition-colors last:border-b-0 hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-[current=true]:bg-select-bg aria-[current=true]:shadow-[inset_2px_0_0_var(--select)]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-sm">
                      {item.job.label}
                    </span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {item.customerName ?? '—'}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'text-xs tabular-nums',
                      item.overdue
                        ? STATUS_TONE.critical.text
                        : 'text-muted-foreground',
                    )}
                  >
                    {due}
                  </span>
                </button>
              )
            })}
          </div>
        ),
      )}
    </Card>
  )
}

function ReportedFacts({ item }: { item: MarkAccountabilityDetailDto }) {
  const when = item.reportedAt
    ? formatDay(labCalendarDayKey(new Date(item.reportedAt)))
    : '—'
  const who = item.reportedByName ?? '—'
  return (
    <dl className="divide-y border-t px-5">
      <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)] gap-3 py-2">
        <dt className="text-muted-foreground text-sm">{t`Lançamento`}</dt>
        <dd className="text-sm">{t`Lançada em ${when} por ${who}`}</dd>
      </div>
      <div className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] items-center gap-3 py-2">
        <dt className="text-muted-foreground text-sm">
          {t`Referência no sistema do órgão`}
        </dt>
        <dd className="min-w-0 truncate font-mono text-sm">
          {item.authorityRef ?? '—'}
        </dd>
        {item.authorityRef ? <CopyValue value={item.authorityRef} /> : <span />}
      </div>
    </dl>
  )
}

function Detail({
  publicId,
  canReport,
  onNext,
}: {
  publicId: string
  canReport: boolean
  onNext: () => void
}) {
  const queryClient = useQueryClient()
  const item = useAccountabilityItem(publicId)
  const [authorityRef, setAuthorityRef] = useState('')
  const data = item.data?.data
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: markKeys.all })
  const reported = useMutation({
    mutationFn: () =>
      calibraApi.marks.markAccountabilityReported({
        params: { id: data?.id ?? 0 },
        body: {
          authorityRef: authorityRef.trim() || null,
          evidenceAttachmentId: null,
        },
      }),
    onSuccess: async () => {
      toast.success(t`Lançada`)
      setAuthorityRef('')
      await refresh()
      onNext()
    },
    onError: (error) => toast.error(error.message),
  })
  const unavailable = useMutation({
    mutationFn: () =>
      calibraApi.marks.noteAuthorityUnavailable({
        params: { id: data?.id ?? 0 },
        body: { evidenceAttachmentId: null, note: null },
      }),
    onSuccess: async () => {
      toast.success(t`Registrado. O serviço continua a lançar.`)
      await refresh()
    },
    onError: (error) => toast.error(error.message),
  })
  const reopen = useMutation({
    mutationFn: () =>
      calibraApi.marks.reopenAccountability({
        params: { id: data?.id ?? 0 },
        body: { reason: t`Reaberto para corrigir o lançamento` },
      }),
    onSuccess: () => refresh(),
    onError: (error) => toast.error(error.message),
  })
  if (!data) return <Skeleton className="h-96" />
  const job = data.job.label
  const due = data.dueOn ? formatDay(data.dueOn) : '—'
  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center gap-3 border-b px-5 py-4">
        <span className="font-mono font-medium">{job}</span>
        <StatusBadge
          tone={
            data.overdue
              ? 'critical'
              : MARK_ACCOUNTABILITY_STATUS.tone(data.status)
          }
        >
          {data.overdue
            ? t`Atrasada`
            : MARK_ACCOUNTABILITY_STATUS.label(data.status)}
        </StatusBadge>
        <span className="ms-auto text-muted-foreground text-sm">{t`Prazo: ${due}`}</span>
      </div>
      <dl className="divide-y px-5">
        {data.fields.map((field) => (
          <div
            key={field.key}
            className="grid grid-cols-[minmax(0,12rem)_minmax(0,1fr)_auto] items-center gap-3 py-2"
          >
            <dt className="text-muted-foreground text-sm">
              {accountabilityFieldLabel(field.key)}
            </dt>
            <dd className="min-w-0 truncate text-sm">
              {field.key === 'service_date' && field.value
                ? formatDay(field.value)
                : (field.value ?? '—')}
            </dd>
            {field.value ? <CopyValue value={field.value} /> : <span />}
          </div>
        ))}
      </dl>
      <div className="border-t px-5 py-4">
        <h3 className="mb-2 font-medium text-sm">{t`Marcas de selagem`}</h3>
        {data.noSealRemovedDeclared ? (
          <p className="text-sm">{t`Declarado: nenhuma marca de selagem foi retirada.`}</p>
        ) : null}
        <ul className="flex flex-col gap-1.5">
          {data.seals.map((seal, index) => (
            <li
              key={`${seal.action}-${index}`}
              className="flex flex-wrap items-center gap-2 text-sm"
            >
              <Badge variant="outline">
                {seal.action === 'applied' ? t`Aposta` : t`Retirada`}
              </Badge>
              <span className="text-muted-foreground text-xs">
                ({t`no sistema do órgão:`} {authorityActionWord(seal.action)})
              </span>
              <span>{markTypeLabel(seal.markType)}</span>
              <span className="font-mono">
                {seal.number ??
                  (seal.missingReason
                    ? missingReasonLabel(seal.missingReason)
                    : '—')}
              </span>
              {seal.sealingPoint ? (
                <span className="text-muted-foreground">
                  · {seal.sealingPoint}
                </span>
              ) : null}
              {seal.number ? <CopyValue value={seal.number} /> : null}
            </li>
          ))}
        </ul>
      </div>
      {data.status === 'pending' && canReport ? (
        <div className="flex flex-col gap-3 border-t px-5 py-4">
          <Field label={t`Referência no sistema do órgão (opcional)`}>
            <Input
              value={authorityRef}
              onChange={(event) => setAuthorityRef(event.target.value)}
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              loading={reported.isPending}
              onClick={() => reported.mutate()}
            >
              {t`Lançada, ir para a próxima`}
            </Button>
            <Button
              variant="outline"
              loading={unavailable.isPending}
              onClick={() => unavailable.mutate()}
            >
              {t`O sistema do órgão está fora do ar`}
            </Button>
          </div>
        </div>
      ) : null}
      {data.status === 'reported' ? <ReportedFacts item={data} /> : null}
      {data.status !== 'pending' && canReport ? (
        <div className="border-t px-5 py-4">
          <Button
            variant="outline"
            loading={reopen.isPending}
            onClick={() => reopen.mutate()}
          >
            {t`Reabrir`}
          </Button>
        </div>
      ) : null}
      <div className="border-t px-5 py-4">
        <RecordTimeline
          label={t`Histórico`}
          entries={data.events.map((event) => ({
            id: String(event.id),
            type: 'status',
            title: markEventLabel(event.command),
            actor: event.actorName ?? undefined,
            at: event.occurredAt,
            quote: event.note ?? undefined,
          }))}
        />
      </div>
    </Card>
  )
}

function ExportBar() {
  const today = labCalendarDayKey(new Date())
  const [from, setFrom] = useState(`${today.slice(0, 7)}-01`)
  const [to, setTo] = useState(today)
  const exportCsv = useMutation({
    mutationFn: () => calibraApi.marks.exportAccountability({ from, to }),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file.blob)
      const link = document.createElement('a')
      link.href = url
      link.download = file.fileName
      link.click()
      URL.revokeObjectURL(url)
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label={t`De`} className="w-44">
        <Input
          type="date"
          value={from}
          onChange={(event) => setFrom(event.target.value)}
        />
      </Field>
      <Field label={t`Até`} className="w-44">
        <Input
          type="date"
          value={to}
          onChange={(event) => setTo(event.target.value)}
        />
      </Field>
      <Button
        variant="outline"
        loading={exportCsv.isPending}
        onClick={() => exportCsv.mutate()}
      >
        <DownloadIcon />
        {t`Exportar planilha`}
      </Button>
    </div>
  )
}

export function MarksAccountabilityPage() {
  const list = useAccountabilityList('all')
  const isManager = useIsLabManager()
  const items = list.data?.data ?? []
  const firstPending =
    items.find((item) => item.status === 'pending')?.publicId ?? null
  const [picked, setPicked] = useState<string | null>(null)
  const current = picked ?? firstPending ?? items[0]?.publicId ?? null
  const nextPending = () => {
    const pending = items.filter((item) => item.status === 'pending')
    const index = pending.findIndex((item) => item.publicId === current)
    setPicked(pending[index + 1]?.publicId ?? null)
  }
  return (
    <MarksLayout active="accountability">
      {list.isPending ? (
        <Skeleton className="h-96" />
      ) : items.length === 0 ? (
        <EmptyState
          title={t`Nenhum serviço para lançar`}
          description={t`Um serviço entra aqui quando a primeira marca dele é registrada, ou quando se declara que nenhuma foi retirada.`}
        />
      ) : (
        <div className="flex flex-col gap-4">
          {isManager ? <ExportBar /> : null}
          <div className="grid items-start gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
            <Queue items={items} current={current} onPick={setPicked} />
            {current ? (
              <Detail
                key={current}
                publicId={current}
                canReport={isManager}
                onNext={nextPending}
              />
            ) : null}
          </div>
        </div>
      )}
    </MarksLayout>
  )
}
