import { useState, type ReactElement, type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  AlarmClockIcon,
  ArchiveIcon,
  ChevronRightIcon,
  ListChecksIcon,
  PlusIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { MARK_TYPE_REGISTRY } from '@calibra-facil/shared/country/marks'
import type { MarkNoticeDto, MarkOverviewDto } from '@calibra-facil/contracts'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Card } from '@calibra-facil/ui/card'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useIsLabManager } from '@/hooks/use-current-role'
import { calibraApi } from '@/utils/api'

import {
  foundConditionLabel,
  markTypeLabel,
  noticeKindLabel,
  supplyModelLabel,
  formatDay,
} from './display'
import { markKeys } from './keys'
import { MarksLayout } from './marks-layout'
import { useMarkNotices, useMarkOverview } from './queries'

type TodoItem = {
  key: string
  tone: 'critical' | 'warning' | 'neutral'
  icon: typeof AlarmClockIcon
  title: string
  detail: string
  action: string
  link: (props: { className: string; children: ReactNode }) => ReactElement
}

function todoItems(data: MarkOverviewDto): TodoItem[] {
  const { pending } = data
  const items: TodoItem[] = []
  if (pending.overdueReports > 0) {
    const count = pending.overdueReports
    const first = pending.firstOverdue
    const label = first?.jobLabel ?? ''
    const due = first?.dueOn ? formatDay(first.dueOn) : ''
    items.push({
      key: 'overdue',
      tone: 'critical',
      icon: AlarmClockIcon,
      title: plural(count, {
        0: '0 serviços com prestação de contas atrasada',
        one: '# serviço com prestação de contas atrasada',
        other: '# serviços com prestação de contas atrasada',
      }),
      detail: first ? t`${label} · venceu em ${due}` : '',
      action: t`Lançar`,
      link: (props) => (
        <Link
          to="/dashboard/marks/$section"
          params={{ section: 'accountability' }}
          {...props}
        />
      ),
    })
  }
  if (pending.dueSoonReports > 0) {
    const count = pending.dueSoonReports
    items.push({
      key: 'due-soon',
      tone: 'warning',
      icon: AlarmClockIcon,
      title: plural(count, {
        0: '0 serviços vencem nos próximos 5 dias',
        one: '# serviço vence nos próximos 5 dias',
        other: '# serviços vencem nos próximos 5 dias',
      }),
      detail: t`Lance no sistema do órgão antes do prazo.`,
      action: t`Lançar`,
      link: (props) => (
        <Link
          to="/dashboard/marks/$section"
          params={{ section: 'accountability' }}
          {...props}
        />
      ),
    })
  }
  if (pending.pendingNotices > 0) {
    const count = pending.pendingNotices
    const label = pending.firstNotice?.jobLabel ?? ''
    items.push({
      key: 'notices',
      tone: 'warning',
      icon: TriangleAlertIcon,
      title: plural(count, {
        0: '0 marcas encontradas rompidas, para comunicar ao órgão',
        one: '# marca encontrada rompida, para comunicar ao órgão',
        other: '# marcas encontradas rompidas, para comunicar ao órgão',
      }),
      detail: t`${label} · o texto e as fotos estão prontos`,
      action: t`Ver`,
      link: (props) => (
        <Link to="/dashboard/marks" hash="comunicacoes" {...props} />
      ),
    })
  }
  if (pending.spoiledNotSent.length > 0) {
    const count = pending.spoiledNotSent.length
    const number = pending.spoiledNotSent[0]?.displayNumber ?? ''
    items.push({
      key: 'spoiled',
      tone: 'neutral',
      icon: ArchiveIcon,
      title: plural(count, {
        0: '0 marcas inutilizadas para encaminhar ao órgão',
        one: '# marca inutilizada para encaminhar ao órgão',
        other: '# marcas inutilizadas para encaminhar ao órgão',
      }),
      detail: t`${number} · a declaração está pronta para imprimir`,
      action: t`Ver`,
      link: (props) => (
        <Link
          to="/dashboard/marks/$section"
          params={{ section: 'repair' }}
          {...props}
        />
      ),
    })
  }
  if (pending.legacySeries.length > 0) {
    const count = pending.legacySeries.length
    items.push({
      key: 'legacy',
      tone: 'neutral',
      icon: ListChecksIcon,
      title: plural(count, {
        0: '0 séries informadas antes, para conferir',
        one: '# série informada antes, para conferir',
        other: '# séries informadas antes, para conferir',
      }),
      detail: t`Vieram do cadastro da autorização. Confirme para virarem cartelas e pacotes.`,
      action: t`Conferir`,
      link: (props) => <Link to="/dashboard/marks" hash="series" {...props} />,
    })
  }
  if (pending.heldByFormerMembers > 0) {
    items.push({
      key: 'former',
      tone: 'warning',
      icon: TriangleAlertIcon,
      title: t`Há marcas com quem já saiu do laboratório`,
      detail: t`Recolha essas marcas antes de distribuí-las de novo.`,
      action: t`Ver`,
      link: (props) => (
        <Link to="/dashboard/marks" hash="tecnicos" {...props} />
      ),
    })
  }
  if (pending.authorizationsExpiredWithMarks > 0) {
    items.push({
      key: 'expired',
      tone: 'critical',
      icon: TriangleAlertIcon,
      title: t`A autorização venceu e ainda há marcas em estoque`,
      detail: t`Marcas de uma autorização vencida ou suspensa devem ser devolvidas ao órgão.`,
      action: t`Ver`,
      link: (props) => (
        <Link to="/dashboard/settings/legal-metrology" {...props} />
      ),
    })
  }
  return items
}

const TONE_CLASS = {
  critical: 'border-destructive/40 text-destructive-foreground',
  warning: 'border-warning/45 text-warning-foreground',
  neutral: 'text-muted-foreground',
} as const

function TodoList({ items }: { items: TodoItem[] }) {
  if (items.length === 0) {
    return (
      <Card className="p-4 text-muted-foreground text-sm">
        {t`Nada pendente. Os prazos e as marcas a comunicar aparecem aqui.`}
      </Card>
    )
  }
  return (
    <Card className="divide-y overflow-hidden p-0">
      {items.map((item) => (
        <item.link
          key={item.key}
          className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50"
        >
          <span
            className={`grid size-8 shrink-0 place-items-center rounded-lg border ${TONE_CLASS[item.tone]}`}
          >
            <item.icon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm">{item.title}</span>
            {item.detail ? (
              <span className="block truncate text-muted-foreground text-xs">
                {item.detail}
              </span>
            ) : null}
          </span>
          <span className="inline-flex items-center gap-1 text-muted-foreground text-sm">
            {item.action}
            <ChevronRightIcon className="size-4" />
          </span>
        </item.link>
      ))}
    </Card>
  )
}

function StockSection({
  title,
  rows,
}: {
  title: string
  rows: MarkOverviewDto['stock']
}) {
  if (rows.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-medium text-sm">{title}</h2>
      <Card className="divide-y p-0">
        {rows.map((row) => {
          const total = row.available + row.withTechnicians
          const share = total === 0 ? 0 : row.withTechnicians / total
          const low = row.weeksLeft !== null && row.weeksLeft < 5
          const weeks = row.weeksLeft ?? 0
          const lots = row.openLots
          const origin = row.supplyModel
            ? supplyModelLabel(row.supplyModel)
            : ''
          return (
            <Link
              key={`${row.authorizationId}-${row.markType}`}
              to="/dashboard/marks/$section"
              params={{
                section:
                  MARK_TYPE_REGISTRY[row.markType].role === 'repair'
                    ? 'repair'
                    : 'sealing',
              }}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 hover:bg-accent/50 sm:grid-cols-[minmax(0,16rem)_4rem_minmax(0,1fr)_12rem]"
            >
              <span className="min-w-0">
                <span className="block text-sm">
                  {markTypeLabel(row.markType)}
                </span>
                <span className="block truncate text-muted-foreground text-xs">
                  {plural(lots, {
                    0: 'nenhum lote aberto',
                    one: '# lote aberto',
                    other: '# lotes abertos',
                  })}
                  {origin ? ` · ${origin}` : ''}
                </span>
              </span>
              <span className="font-semibold text-lg tabular-nums">
                {total}
              </span>
              <span
                aria-hidden
                className="hidden h-1.5 overflow-hidden rounded-full bg-muted sm:block"
              >
                <span
                  className="block h-full bg-info"
                  style={{ width: `${Math.round(share * 100)}%` }}
                />
              </span>
              <span
                className={`hidden text-right text-xs sm:block ${low ? 'text-warning-foreground' : 'text-muted-foreground'}`}
              >
                {row.weeksLeft === null
                  ? t`sem uso nos últimos 90 dias`
                  : plural(weeks, {
                      0: 'acaba esta semana',
                      one: 'cerca de # semana',
                      other: 'cerca de # semanas',
                    })}
              </span>
            </Link>
          )
        })}
      </Card>
    </section>
  )
}

function CommunicateNoticeDialog({
  notice,
  onClose,
}: {
  notice: MarkNoticeDto | null
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [channel, setChannel] = useState('')
  const [on, setOn] = useState(() => labCalendarDayKey(new Date()))
  const communicate = useMutation({
    mutationFn: () =>
      calibraApi.marks.communicateNotice({
        params: { id: notice?.id ?? 0 },
        body: { channel, communicatedOn: on, proofAttachmentId: null },
      }),
    onSuccess: async () => {
      toast.success(t`Comunicação registrada`)
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  if (!notice) return null
  const number = notice.numberText ?? t`sem número`
  const job = notice.job.label
  const condition = notice.foundCondition
    ? foundConditionLabel(notice.foundCondition)
    : ''
  const asset = notice.assetLabel ?? ''
  const text = t`Comunicamos que, no serviço ${job} (${asset}), a marca ${number} foi encontrada no estado: ${condition}. As fotos seguem anexas.`
  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{t`Comunicar ao órgão`}</DialogTitle>
          <DialogDescription>
            {t`O texto já traz o número e o serviço. Envie por e-mail ou carta e registre aqui quando enviou.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          <p className="rounded-lg border bg-muted/40 p-3 text-sm">{text}</p>
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            onClick={() => void navigator.clipboard.writeText(text)}
          >
            {t`Copiar texto`}
          </Button>
          <Field label={t`Como foi comunicado`}>
            <Input
              value={channel}
              onChange={(event) => setChannel(event.target.value)}
              placeholder={t`E-mail ao órgão, carta, protocolo`}
            />
          </Field>
          <Field label={t`Data do envio`}>
            <Input
              type="date"
              value={on}
              onChange={(event) => setOn(event.target.value)}
            />
          </Field>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t`Cancelar`}
          </Button>
          <Button
            loading={communicate.isPending}
            disabled={channel.trim().length < 2}
            onClick={() => communicate.mutate()}
          >
            {t`Registrar envio`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

function NoticesSection({ canReport }: { canReport: boolean }) {
  const notices = useMarkNotices('pending')
  const [open, setOpen] = useState<MarkNoticeDto | null>(null)
  const rows = notices.data?.data ?? []
  if (rows.length === 0) return null
  return (
    <section id="comunicacoes" className="flex flex-col gap-2">
      <h2 className="font-medium text-sm">{t`Comunicar ao órgão`}</h2>
      <Card className="divide-y p-0">
        {rows.map((notice) => {
          const job = notice.job.label
          const customer = notice.customerName ?? ''
          return (
            <div
              key={notice.id}
              className="flex flex-wrap items-center gap-3 px-4 py-3"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-sm">
                  {noticeKindLabel(notice.kind)} ·{' '}
                  {markTypeLabel(notice.markType)}{' '}
                  <span className="font-mono">{notice.numberText ?? '—'}</span>
                </span>
                <span className="block text-muted-foreground text-xs">
                  {t`${job} · ${customer}`}
                </span>
              </span>
              {canReport ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setOpen(notice)}
                >
                  {t`Registrar comunicação`}
                </Button>
              ) : null}
            </div>
          )
        })}
      </Card>
      <CommunicateNoticeDialog notice={open} onClose={() => setOpen(null)} />
    </section>
  )
}

export function MarksPendingPage() {
  const overview = useMarkOverview()
  const isManager = useIsLabManager()
  const data = overview.data?.data
  return (
    <MarksLayout
      active="pending"
      primaryAction={
        isManager ? (
          <Button render={<Link to="/dashboard/marks/receive" />}>
            <PlusIcon />
            {t`Receber marcas`}
          </Button>
        ) : undefined
      }
    >
      {overview.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar as marcas.`}</AlertTitle>
          <AlertDescription>{overview.error.message}</AlertDescription>
        </Alert>
      ) : !data ? (
        <Skeleton className="h-64" />
      ) : data.authorizations.length === 0 ? (
        <EmptyState
          title={t`Cadastre a autorização primeiro`}
          description={t`As marcas pertencem a uma autorização de metrologia legal. Cadastre-a em Configurações para receber marcas.`}
          primaryAction={{
            label: t`Abrir metrologia legal`,
            render: <Link to="/dashboard/settings/legal-metrology" />,
          }}
        />
      ) : (
        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">{t`Precisa de você`}</h2>
            <TodoList items={todoItems(data)} />
          </section>
          <StockSection
            title={t`Marcas de reparo`}
            rows={data.stock.filter(
              (row) => MARK_TYPE_REGISTRY[row.markType].role === 'repair',
            )}
          />
          <StockSection
            title={t`Marcas de selagem`}
            rows={data.stock.filter(
              (row) => MARK_TYPE_REGISTRY[row.markType].role === 'sealing',
            )}
          />
          <StockSection
            title={t`Marcas de verificação`}
            rows={data.stock.filter((row) => {
              const role = MARK_TYPE_REGISTRY[row.markType].role
              return role === 'verification' || role === 'rejection'
            })}
          />
          <NoticesSection canReport={isManager} />
          {data.pending.legacySeries.length > 0 ? (
            <section id="series" className="flex flex-col gap-2">
              <h2 className="font-medium text-sm">{t`Séries informadas antes`}</h2>
              <Card className="divide-y p-0">
                {data.pending.legacySeries.map((series) => (
                  <div
                    key={`${series.authorizationId}-${series.text}`}
                    className="flex flex-wrap items-center gap-3 px-4 py-3"
                  >
                    <span className="min-w-0 flex-1 font-mono text-sm">
                      {series.text}
                    </span>
                    {isManager ? (
                      <Button
                        size="sm"
                        variant="outline"
                        render={
                          <Link
                            to="/dashboard/marks/receive"
                            search={{ series: series.text }}
                          />
                        }
                      >
                        {t`Conferir e receber`}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </Card>
            </section>
          ) : null}
          <section id="tecnicos" className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">{t`Com os técnicos`}</h2>
            {data.holders.length === 0 ? (
              <Card className="p-4 text-muted-foreground text-sm">
                {t`Nenhuma marca distribuída. Uma marca só pode ser aposta depois de distribuída a um técnico.`}
              </Card>
            ) : (
              <Card className="divide-y p-0">
                {data.holders.map((holder) => {
                  const next = holder.nextRepairMark
                  return (
                    <div
                      key={holder.userId}
                      className="flex flex-wrap items-center gap-3 px-4 py-3"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm">
                          {holder.active
                            ? holder.name
                            : t`Ex-membro do laboratório`}
                        </span>
                        {next ? (
                          <span className="block text-muted-foreground text-xs">
                            {t`Próxima marca de reparo:`}{' '}
                            <span className="font-mono">{next}</span>
                          </span>
                        ) : null}
                      </span>
                      <span className="text-muted-foreground text-sm">
                        {holder.counts
                          .map(
                            (entry) =>
                              `${entry.count} · ${markTypeLabel(entry.markType)}`,
                          )
                          .join(' · ')}
                      </span>
                    </div>
                  )
                })}
              </Card>
            )}
          </section>
        </div>
      )}
    </MarksLayout>
  )
}
