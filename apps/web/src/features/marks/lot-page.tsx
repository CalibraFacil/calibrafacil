import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { PrinterIcon, TriangleAlertIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { labCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import {
  MARK_SPOIL_REASONS,
  MARK_STATUSES,
  type MarkSpoilReason,
  type MarkStatus,
} from '@calibra-facil/shared/marks'
import { MARK_STATUS } from '@calibra-facil/shared/mark-labels'
import type {
  MarkDeclarationDto,
  MarkLotDetailDto,
  MarkRowDto,
} from '@calibra-facil/contracts'
import type { MarkCloseCommand } from '@calibra-facil/schemas/machines/marks'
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
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { RecordTimeline } from '@calibra-facil/ui/record-timeline'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { toast } from '@calibra-facil/ui/toast-facade'
import { useSession } from '@calibra-facil/auth/client'

import { useIsLabManager } from '@/hooks/use-current-role'
import { calibraApi } from '@/utils/api'

import {
  markEventLabel,
  markSpanLabel,
  markTypeLabel,
  spoilReasonLabel,
  supplyModelLabel,
  formatDay,
  formatCents,
} from './display'
import { markKeys } from './keys'
import { MarksLayout } from './marks-layout'
import { useMarkLot, useMarkTechnicians } from './queries'

const CELL_CLASS: Record<MarkStatus, string> = {
  available: 'border-border bg-background text-muted-foreground',
  with_technician: 'border-info/50 bg-info/12 text-info-foreground',
  applied: 'border-success/55 bg-success/16 text-success-foreground',
  removed: 'border-border bg-muted text-muted-foreground',
  found_broken:
    'border-dashed border-warning bg-warning/10 text-warning-foreground',
  spoiled: 'border-warning/75 bg-warning/28 text-warning-foreground',
  lost: 'border-destructive/60 bg-destructive/14 text-destructive-foreground',
  stolen:
    'border-dashed border-destructive/80 bg-destructive/5 text-destructive-foreground',
  returned: 'border-dashed border-border bg-background text-muted-foreground',
  cancelled: 'border-border bg-background text-muted-foreground line-through',
}

const CLOSE_LABELS = {
  spoil: () => t`Inutilizar`,
  lose: () => t`Registrar extravio`,
  report_stolen: () => t`Registrar roubo`,
  return_to_authority: () => t`Devolver ao órgão`,
  cancel: () => t`Cancelar numeração`,
} satisfies Record<MarkCloseCommand, () => string>

type Dialogs =
  | { kind: 'none' }
  | { kind: 'distribute' }
  | { kind: 'close'; command: MarkCloseCommand }
  | { kind: 'reinstate' }
  | { kind: 'declaration'; declaration: MarkDeclarationDto }

function shortNumber(mark: MarkRowDto): string {
  return mark.displayNumber.length > 6
    ? mark.displayNumber.slice(-6)
    : mark.displayNumber
}

function NumberGrid({
  marks,
  selected,
  onToggle,
}: {
  marks: MarkRowDto[]
  selected: ReadonlySet<number>
  onToggle: (mark: MarkRowDto, extend: boolean) => void
}) {
  return (
    <div
      role="group"
      aria-label={t`Números da cartela`}
      className="grid grid-cols-5 gap-1 p-4 sm:grid-cols-10"
    >
      {marks.map((mark) => {
        const label = MARK_STATUS.label(mark.status)
        const holder = mark.holderName ? ` · ${mark.holderName}` : ''
        return (
          <button
            key={mark.id}
            type="button"
            title={`${mark.displayNumber} · ${label}${holder}`}
            aria-pressed={selected.has(mark.id)}
            onClick={(event) => onToggle(mark, event.shiftKey)}
            className={`grid h-8 min-w-0 place-items-center rounded-md border font-mono text-[11px] tracking-tight ${CELL_CLASS[mark.status]} ${selected.has(mark.id) ? 'outline-2 outline-foreground outline-offset-1' : ''}`}
          >
            {shortNumber(mark)}
          </button>
        )
      })}
    </div>
  )
}

function Situations({ marks }: { marks: MarkRowDto[] }) {
  return (
    <div className="grid grid-cols-1 border-t sm:grid-cols-2">
      {MARK_STATUSES.map((status) => {
        const count = marks.filter((mark) => mark.status === status).length
        return (
          <div
            key={status}
            className={`flex items-center gap-2 px-4 py-2 text-sm ${count === 0 ? 'text-muted-foreground' : ''}`}
          >
            <span
              aria-hidden
              className={`size-3.5 rounded-sm border ${CELL_CLASS[status]}`}
            />
            <span className="flex-1">{MARK_STATUS.label(status)}</span>
            <span className="tabular-nums">{count}</span>
          </div>
        )
      })}
    </div>
  )
}

function OriginFacts({ lot }: { lot: MarkLotDetailDto }) {
  const rows: Array<[string, string | null]> = [
    [t`Origem`, supplyModelLabel(lot.supplyModel)],
    [t`Pedido no órgão`, lot.authorityRequestRef],
    [t`GRU`, lot.feeSlipNumber],
    [
      t`Valor`,
      lot.feeAmountCents === null ? null : formatCents(lot.feeAmountCents),
    ],
    [t`Pagamento`, lot.feePaidOn ? formatDay(lot.feePaidOn) : null],
    [t`Retirada no órgão`, lot.handoverOn ? formatDay(lot.handoverOn) : null],
    [t`Fornecedor`, lot.supplierName],
    [t`CNPJ do fornecedor`, lot.supplierTaxId],
    [t`Nota fiscal`, lot.invoiceNumber],
    [
      t`Nota anexada no sistema do órgão`,
      lot.invoiceFiledWithAuthorityOn
        ? formatDay(lot.invoiceFiledWithAuthorityOn)
        : null,
    ],
    [t`Lote da embalagem`, lot.packLotCode],
    [t`Devolver até`, lot.returnDueOn ? formatDay(lot.returnDueOn) : null],
    [t`Recebido por`, lot.receivedByName],
  ]
  return (
    <DetailsList>
      {rows
        .filter((row): row is [string, string] => Boolean(row[1]))
        .map(([label, value]) => (
          <DetailsItem key={label} label={label}>
            {value}
          </DetailsItem>
        ))}
    </DetailsList>
  )
}

function DistributeDialog({
  open,
  markIds,
  onClose,
}: {
  open: boolean
  markIds: number[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const session = useSession()
  const technicians = useMarkTechnicians(open)
  const [holder, setHolder] = useState('')
  const [on, setOn] = useState(() => labCalendarDayKey(new Date()))
  const self = session.data?.user.id ?? ''
  const distribute = useMutation({
    mutationFn: (holderUserId: string) =>
      calibraApi.marks.distributeMarks({ body: { markIds, holderUserId, on } }),
    onSuccess: async () => {
      toast.success(t`Marcas distribuídas`)
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  const count = markIds.length
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>
            {plural(count, {
              0: 'Distribuir 0 marcas',
              one: 'Distribuir # marca',
              other: 'Distribuir # marcas',
            })}
          </DialogTitle>
          <DialogDescription>
            {t`Só o técnico que recebe as marcas pode apô-las num serviço.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          <Field label={t`Técnico`}>
            <NativeSelect
              value={holder}
              onChange={(event) => setHolder(event.target.value)}
              className="w-full"
            >
              <NativeSelectOption value="">{t`Escolha o técnico`}</NativeSelectOption>
              {(technicians.data?.data ?? []).map((technician) => (
                <NativeSelectOption key={technician.id} value={technician.id}>
                  {technician.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t`Data`}>
            <Input
              type="date"
              value={on}
              onChange={(event) => setOn(event.target.value)}
            />
          </Field>
        </DialogPanel>
        <DialogFooter>
          {self ? (
            <Button
              variant="outline"
              loading={distribute.isPending}
              onClick={() => distribute.mutate(self)}
            >
              {t`Distribuir a mim`}
            </Button>
          ) : null}
          <Button
            disabled={!holder}
            loading={distribute.isPending}
            onClick={() => distribute.mutate(holder)}
          >
            {t`Distribuir`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

function CloseDialog({
  command,
  markIds,
  onClose,
  onDeclaration,
}: {
  command: MarkCloseCommand
  markIds: number[]
  onClose: () => void
  onDeclaration: (declaration: MarkDeclarationDto) => void
}) {
  const queryClient = useQueryClient()
  const [on, setOn] = useState(() => labCalendarDayKey(new Date()))
  const [reason, setReason] = useState('')
  const [spoilReason, setSpoilReason] = useState<MarkSpoilReason>('damaged')
  const [police, setPolice] = useState('')
  const [sentOn, setSentOn] = useState('')
  const close = useMutation({
    mutationFn: () =>
      calibraApi.marks.closeMarks({
        body: {
          markIds,
          command,
          on,
          spoilReason: command === 'spoil' ? spoilReason : null,
          reason: reason.trim() || null,
          policeReportNumber: police.trim() || null,
          evidenceAttachmentId: null,
          sentToAuthorityOn: sentOn || null,
        },
      }),
    onSuccess: async (response) => {
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
      onDeclaration(response.data)
    },
    onError: (error) => toast.error(error.message),
  })
  const policeNeeded = command === 'lose' || command === 'report_stolen'
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{CLOSE_LABELS[command]()}</DialogTitle>
          <DialogDescription>
            {plural(markIds.length, {
              0: '0 marcas selecionadas. Uma declaração com os números fica pronta para imprimir.',
              one: '# marca selecionada. Uma declaração com o número fica pronta para imprimir.',
              other:
                '# marcas selecionadas. Uma declaração com os números fica pronta para imprimir.',
            })}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-4">
          {command === 'spoil' ? (
            <Field label={t`Motivo`}>
              <NativeSelect
                value={spoilReason}
                onChange={(event) => {
                  const value = MARK_SPOIL_REASONS.find(
                    (item) => item === event.target.value,
                  )
                  if (value) setSpoilReason(value)
                }}
                className="w-full"
              >
                {MARK_SPOIL_REASONS.map((item) => (
                  <NativeSelectOption key={item} value={item}>
                    {spoilReasonLabel(item)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          ) : null}
          <Field label={t`Data`}>
            <Input
              type="date"
              value={on}
              onChange={(event) => setOn(event.target.value)}
            />
          </Field>
          {policeNeeded ? (
            <Field label={t`Número do boletim de ocorrência`}>
              <Input
                value={police}
                onChange={(event) => setPolice(event.target.value)}
              />
            </Field>
          ) : null}
          {command === 'spoil' || command === 'return_to_authority' ? (
            <Field label={t`Entregue ao órgão em`}>
              <Input
                type="date"
                value={sentOn}
                onChange={(event) => setSentOn(event.target.value)}
              />
            </Field>
          ) : null}
          <Field label={command === 'cancel' ? t`Motivo` : t`Observação`}>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t`Voltar`}
          </Button>
          <Button
            loading={close.isPending}
            disabled={command === 'cancel' && reason.trim().length < 3}
            onClick={() => close.mutate()}
          >
            {CLOSE_LABELS[command]()}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

function reasonText(reason: string): string {
  const spoil = MARK_SPOIL_REASONS.find((item) => item === reason)
  return spoil ? spoilReasonLabel(spoil) : reason
}

function DeclarationDialog({
  declaration,
  onClose,
}: {
  declaration: MarkDeclarationDto
  onClose: () => void
}) {
  const on = formatDay(declaration.on)
  const lab = declaration.laboratoryName
  const authorization = declaration.authorizationNumber ?? '—'
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogPopup className="print:shadow-none">
        <DialogHeader>
          <DialogTitle>{t`Declaração`}</DialogTitle>
          <DialogDescription>
            {t`${lab}, autorização ${authorization}, declara em ${on} a situação das marcas abaixo.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {declaration.policeReportNumber ? (
            <p className="mb-3 text-sm">
              {t`Boletim de ocorrência`}: {declaration.policeReportNumber}
            </p>
          ) : null}
          <ul className="flex flex-col gap-1 text-sm">
            {declaration.marks.map((mark) => (
              <li key={mark.displayNumber}>
                {markTypeLabel(mark.markType)} ·{' '}
                <span className="font-mono">{mark.displayNumber}</span>
                {mark.reason ? ` · ${reasonText(mark.reason)}` : ''}
              </li>
            ))}
          </ul>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t`Fechar`}
          </Button>
          <Button onClick={() => window.print()}>
            <PrinterIcon />
            {t`Imprimir`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

export function MarkLotPage({ lotId }: { lotId: string }) {
  const lot = useMarkLot(lotId)
  const isManager = useIsLabManager()
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set())
  const [anchor, setAnchor] = useState<number | null>(null)
  const [dialog, setDialog] = useState<Dialogs>({ kind: 'none' })
  const data = lot.data?.data
  const marks = data?.marks ?? []
  const selectedMarks = marks.filter((mark) => selected.has(mark.id))
  const ids = selectedMarks.map((mark) => mark.id)
  const all = (status: MarkStatus | MarkStatus[]) =>
    selectedMarks.length > 0 &&
    selectedMarks.every((mark) =>
      Array.isArray(status)
        ? status.includes(mark.status)
        : mark.status === status,
    )
  const collect = useMutation({
    mutationFn: () =>
      calibraApi.marks.collectMarks({ body: { markIds: ids, on: null } }),
    onSuccess: async () => {
      toast.success(t`Marcas recolhidas`)
      setSelected(new Set())
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
    },
    onError: (error) => toast.error(error.message),
  })
  const toggle = (mark: MarkRowDto, extend: boolean) => {
    const index = marks.findIndex((candidate) => candidate.id === mark.id)
    if (extend && anchor !== null) {
      const from = Math.min(anchor, index)
      const to = Math.max(anchor, index)
      setSelected(new Set(marks.slice(from, to + 1).map((item) => item.id)))
      return
    }
    setAnchor(index)
    const next = new Set(selected)
    if (next.has(mark.id)) next.delete(mark.id)
    else next.add(mark.id)
    setSelected(next)
  }
  const selectNextAvailable = (count: number) => {
    setSelected(
      new Set(
        marks
          .filter((mark) => mark.status === 'available')
          .slice(0, count)
          .map((mark) => mark.id),
      ),
    )
  }
  const title = data ? markTypeLabel(data.markType) : undefined
  const selectedCount = selectedMarks.length
  return (
    <MarksLayout active={null} title={title}>
      {lot.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar a cartela.`}</AlertTitle>
          <AlertDescription>{lot.error.message}</AlertDescription>
        </Alert>
      ) : !data ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="p-0">
              <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
                <span className="font-medium text-sm">
                  {data.firstDisplay} – {data.lastDisplay}
                </span>
                <span className="text-muted-foreground text-sm">
                  {plural(data.quantity, {
                    0: '0 números',
                    one: '# número',
                    other: '# números',
                  })}
                </span>
                {isManager ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="ms-auto"
                    onClick={() => selectNextAvailable(10)}
                  >
                    {t`Próximas 10 disponíveis`}
                  </Button>
                ) : null}
              </div>
              <NumberGrid marks={marks} selected={selected} onToggle={toggle} />
              {selectedCount > 0 ? (
                <div className="mx-4 mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-foreground px-3 py-2 text-sm">
                  <span>
                    {plural(selectedCount, {
                      0: '0 selecionadas',
                      one: '# selecionada',
                      other: '# selecionadas',
                    })}
                  </span>
                  <span className="ms-auto flex flex-wrap gap-1.5">
                    {isManager && all('available') ? (
                      <Button
                        size="sm"
                        onClick={() => setDialog({ kind: 'distribute' })}
                      >
                        {t`Distribuir`}
                      </Button>
                    ) : null}
                    {isManager && all('with_technician') ? (
                      <Button
                        size="sm"
                        variant="outline"
                        loading={collect.isPending}
                        onClick={() => collect.mutate()}
                      >
                        {t`Recolher`}
                      </Button>
                    ) : null}
                    {all(['available', 'with_technician'])
                      ? (isManager
                          ? ([
                              'spoil',
                              'lose',
                              'report_stolen',
                              'return_to_authority',
                              'cancel',
                            ] as const)
                          : (['spoil'] as const)
                        ).map((command) => (
                          <Button
                            key={command}
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setDialog({ kind: 'close', command })
                            }
                          >
                            {CLOSE_LABELS[command]()}
                          </Button>
                        ))
                      : null}
                    {isManager &&
                    all([
                      'spoiled',
                      'lost',
                      'stolen',
                      'returned',
                      'cancelled',
                    ]) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setDialog({ kind: 'reinstate' })}
                      >
                        {t`Reativar`}
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setSelected(new Set())}
                    >
                      {t`Limpar`}
                    </Button>
                  </span>
                </div>
              ) : null}
              <Situations marks={marks} />
            </Card>
            <RecordTimeline
              label={t`Histórico`}
              entries={data.events.map((event) => {
                const span = markSpanLabel(event.marks)
                return {
                  id: String(event.id),
                  type: 'status',
                  title: span
                    ? `${markEventLabel(event.command)} · ${span}`
                    : markEventLabel(event.command),
                  actor: event.actorName ?? undefined,
                  at: event.occurredAt,
                  quote: event.note ?? undefined,
                }
              })}
            />
          </div>
          <DetailsSection title={t`De onde veio`}>
            <OriginFacts lot={data} />
          </DetailsSection>
        </div>
      )}
      <DistributeDialog
        open={dialog.kind === 'distribute'}
        markIds={ids}
        onClose={() => {
          setDialog({ kind: 'none' })
          setSelected(new Set())
        }}
      />
      {dialog.kind === 'close' ? (
        <CloseDialog
          command={dialog.command}
          markIds={ids}
          onClose={() => setDialog({ kind: 'none' })}
          onDeclaration={(declaration) => {
            setSelected(new Set())
            setDialog({ kind: 'declaration', declaration })
          }}
        />
      ) : null}
      {dialog.kind === 'reinstate' ? (
        <ReinstateDialog
          markIds={ids}
          onClose={() => {
            setDialog({ kind: 'none' })
            setSelected(new Set())
          }}
        />
      ) : null}
      {dialog.kind === 'declaration' ? (
        <DeclarationDialog
          declaration={dialog.declaration}
          onClose={() => setDialog({ kind: 'none' })}
        />
      ) : null}
    </MarksLayout>
  )
}

function ReinstateDialog({
  markIds,
  onClose,
}: {
  markIds: number[]
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [reason, setReason] = useState('')
  const reinstate = useMutation({
    mutationFn: () =>
      calibraApi.marks.reinstateMarks({ body: { markIds, reason } }),
    onSuccess: async () => {
      toast.success(t`Marcas reativadas`)
      await queryClient.invalidateQueries({ queryKey: markKeys.all })
      onClose()
    },
    onError: (error) => toast.error(error.message),
  })
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())}>
      <DialogPopup>
        <DialogHeader>
          <DialogTitle>{t`Reativar marcas`}</DialogTitle>
          <DialogDescription>{t`Use quando a situação foi registrada por engano. O motivo fica no histórico.`}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Field label={t`Motivo`}>
            <Input
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </Field>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t`Voltar`}</Button>
          <Button
            disabled={reason.trim().length < 3}
            loading={reinstate.isPending}
            onClick={() => reinstate.mutate()}
          >
            {t`Reativar`}
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
