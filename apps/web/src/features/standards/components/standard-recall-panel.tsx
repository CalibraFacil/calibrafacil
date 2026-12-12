import { JOB_STATUS } from '@calibra-facil/schemas'
import { useState, type Ref } from 'react'
import { Link } from '@tanstack/react-router'
import { toast } from '@calibra-facil/ui/toast-facade'
import { CircleAlertIcon, PlusIcon } from 'lucide-react'
import { OutOfToleranceIcon } from '@calibra-facil/ui/metrology-icons'

import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { ValueTable } from '@/shared/value-table'
import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'
import { Spinner } from '@calibra-facil/ui/spinner'
import { Panel, PanelHeader } from '@calibra-facil/ui/instrument-panel'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { DetailsItem, DetailsList } from '@calibra-facil/ui/details-list'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { HideFromManager, ShowForManager } from '@/components/permission-gate'
import { focusPageHeaderAfterRender } from '@/shared/page-header-focus'
import { OperationUnavailableNotice } from '@/components/availability/action-availability-gate'
import {
  formatStandardDate,
  standardDateInputValue,
} from '@/features/standards/dates'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import {
  useImpactedCertificatesData,
  useSendStandardRecall,
  useStandardRecallData,
} from '@/features/standards/queries'
import type {
  ImpactedCertificate,
  InFlightRecallJob,
  StandardRecall,
  StandardRecallAcknowledgedVia,
  StandardRecallNotification,
  StandardStatus,
} from '@/features/standards/types'
import { recallStepLabel } from '@/features/standards/record-model'
import { formatInstant } from '@calibra-facil/shared/format'
import { OOT_NOTIFICATION_STATUS } from '@calibra-facil/schemas/machines'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { pluralize } from '@/features/standards/plural'
import { STATUS_HELP } from '@/lib/status-help'

const ACKNOWLEDGED_VIA_LABELS: Record<StandardRecallAcknowledgedVia, string> = {
  email_link: 'link do e-mail',
  portal_link: 'portal',
  manual: 'registro manual',
}

function dateInputToIsoStart(value: string): string | undefined {
  return value ? `${value}T00:00:00.000Z` : undefined
}

function dateInputToIsoEnd(value: string): string | undefined {
  return value ? `${value}T23:59:59.999Z` : undefined
}

/**
 * §7.10 recall panel for the standard detail page. Rendered
 * when the standard is OUT_OF_TOLERANCE or a recall campaign already exists:
 * DRAFT shows the review-and-approve wizard; SENT shows the notification
 * dashboard with per-certificate acknowledgement status.
 */
export function StandardRecallPanel({
  id,
  standardStatus,
  panelRef,
  expanded,
  onExpandedChange,
}: {
  id: string
  standardStatus: StandardStatus
  /** Lets the page scroll to the panel and focus it (the primary command). */
  panelRef?: Ref<HTMLElement>
  /**
   * The wizard (or the notification dashboard) is open. Collapsed, the panel
   * is a summary with the recall step's button, so the record's tabs stay in view;
   * the page's primary command opens it.
   */
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
}) {
  const isOutOfTolerance = standardStatus === 'OUT_OF_TOLERANCE'
  const recallQuery = useStandardRecallData(id)
  const recall = recallQuery.data?.data ?? null

  if (!isOutOfTolerance && !recall) {
    return null
  }

  return (
    <Panel
      ref={panelRef}
      tabIndex={-1}
      className="scroll-mt-4 p-4 outline-none sm:p-5"
    >
      <PanelHeader
        title={
          <span className="flex items-center gap-2">
            <OutOfToleranceIcon
              aria-hidden
              className="size-4.5 shrink-0 text-destructive-foreground"
            />
            Recall e impacto
          </span>
        }
        description="Certificados emitidos com este padrão e a notificação dos clientes afetados (ISO/IEC 17025 §7.10)."
      />
      <div className="mt-4">
        {!expanded ? (
          <RecallSummary
            recall={recall}
            isLoading={recallQuery.isLoading}
            onOpen={() => onExpandedChange(true)}
          />
        ) : recallQuery.isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-9 w-64 max-w-full" />
            <Skeleton className="h-40 w-full rounded-xl" />
          </div>
        ) : recallQuery.error ? (
          <p className="text-sm text-muted-foreground">
            Não foi possível carregar os dados do recall.
          </p>
        ) : recall?.status === 'SENT' ? (
          <RecallSentDashboard id={id} recall={recall} />
        ) : (
          <RecallDraftWizard id={id} recall={recall} />
        )}
        {expanded ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-4"
            aria-expanded
            onClick={() => onExpandedChange(false)}
          >
            Recolher recall
          </Button>
        ) : null}
      </div>
    </Panel>
  )
}

/**
 * The collapsed recall: where it stands in one or two lines, and the way in.
 * The button is outline and carries the same step name as the header's
 * primary (`recallStepLabel`): the page's one ink command is that primary
 * (and, once open, the wizard's approval).
 */
function RecallSummary({
  recall,
  isLoading,
  onOpen,
}: {
  recall: StandardRecall | null
  isLoading: boolean
  onOpen: () => void
}) {
  if (isLoading) return <Skeleton className="h-9 w-80 max-w-full" />
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-1">
        <p className="text-pretty text-sm">
          {recall?.status === 'SENT' ? (
            <>
              Recall enviado:{' '}
              <span className="font-mono tabular-nums">
                {recall.counts.total}
              </span>{' '}
              {recall.counts.total === 1 ? 'notificação' : 'notificações'},{' '}
              <span className="font-mono tabular-nums">
                {recall.counts.acknowledged}
              </span>{' '}
              {recall.counts.acknowledged === 1 ? 'confirmada' : 'confirmadas'}.
            </>
          ) : (
            'Avalie o impacto nos certificados emitidos com este padrão e aprove a notificação dos clientes afetados.'
          )}
        </p>
        {recall ? <NcReference recall={recall} /> : null}
      </div>
      <Button variant="outline" aria-expanded={false} onClick={onOpen}>
        {recall?.status === 'SENT'
          ? 'Ver notificações'
          : recallStepLabel(recall?.status)}
      </Button>
    </div>
  )
}

/** "3 confirmadas": the number in mono, a finding in its tone's text colour. */
function RecallCount({
  value,
  label,
  tone,
}: {
  value: number
  label: string
  tone?: 'ok' | 'warning' | 'critical'
}) {
  return (
    <span className={tone ? STATUS_TONE[tone].text : undefined}>
      <span
        className={cn(
          'font-medium font-mono tabular-nums',
          !tone && 'text-foreground',
        )}
      >
        {value}
      </span>{' '}
      {label}
    </span>
  )
}

function NcReference({ recall }: { recall: StandardRecall }) {
  return (
    <p className="text-sm text-muted-foreground">
      Não conformidade vinculada:{' '}
      <Link
        to="/dashboard/nc/$id"
        params={{ id: String(recall.ncId) }}
        className="font-mono font-medium text-primary underline-offset-4 hover:underline"
      >
        {recall.ncNumber}
      </Link>
    </p>
  )
}

// ---------------------------------------------------------------------------
// DRAFT state: review window + impacted certificates + approval-gated send
// ---------------------------------------------------------------------------

function RecallDraftWizard({
  id,
  recall,
  hideNotified = false,
}: {
  id: string
  recall: StandardRecall | null
  /** SENT-state "Adicionar certificados": only rows not yet notified. */
  hideNotified?: boolean
}) {
  // The impact query and the notification send are cloud commands; a
  // connected desktop runs both.
  const impactAvailability = useOperationAvailability(
    'standards',
    'getImpactedCertificates',
  )
  const sendAvailability = useOperationAvailability('standards', 'sendRecall')
  const blocked = !impactAvailability.available || !sendAvailability.available
  const [fromInput, setFromInput] = useState('')
  const [toInput, setToInput] = useState('')
  const [excludedJobIds, setExcludedJobIds] = useState<number[]>([])
  // What the confirmation names is frozen when it opens: once the send
  // succeeds the rows refetch as notified, and the dialog must not flicker to
  // "0 certificados" while it animates out.
  // The jobs and window are frozen with it: the send goes out for exactly what
  // the dialog names, even if the selection or the period changes behind it.
  const [confirm, setConfirm] = useState<{
    open: boolean
    jobIds: number[]
    certificates: number
    customers: number
    from: string | null
    to: string | null
  } | null>(null)

  const impactedQuery = useImpactedCertificatesData(id, {
    from: dateInputToIsoStart(fromInput),
    to: dateInputToIsoEnd(toInput),
    enabled: impactAvailability.available,
  })
  const impacted = impactedQuery.data
  const sendMutation = useSendStandardRecall(id)

  const rows = (impacted?.data ?? []).filter(
    (row) => !hideNotified || !row.alreadyNotified,
  )
  const selectableRows = rows.filter((row) => !row.alreadyNotified)
  const excluded = new Set(excludedJobIds)
  const selectedRows = selectableRows.filter((row) => !excluded.has(row.jobId))
  const selectedJobIds = selectedRows.map((row) => row.jobId)
  const selectedCustomers = new Set(selectedRows.map((row) => row.customer.id))
    .size

  const fromValue =
    fromInput || (impacted ? standardDateInputValue(impacted.window.from) : '')
  const toValue =
    toInput || (impacted ? standardDateInputValue(impacted.window.to) : '')

  const toggleRow = (jobId: number, checked: boolean) => {
    setExcludedJobIds((prev) =>
      checked ? prev.filter((value) => value !== jobId) : [...prev, jobId],
    )
  }

  const toggleAll = (checked: boolean) => {
    setExcludedJobIds(checked ? [] : selectableRows.map((row) => row.jobId))
  }

  const handleConfirmSend = () => {
    if (!confirm || confirm.jobIds.length === 0) return
    sendMutation.mutate(
      {
        jobIds: confirm.jobIds,
        from: confirm.from ?? undefined,
        to: confirm.to ?? undefined,
      },
      {
        onSuccess: (result) => {
          setConfirm((current) =>
            current ? { ...current, open: false } : null,
          )
          setExcludedJobIds([])
          // The recall turns SENT and this wizard (dialog and trigger with it)
          // is replaced by the dashboard: hand focus to the page header.
          focusPageHeaderAfterRender()
          toast.success(
            `Recall aprovado: ${pluralize(result.data.created, 'notificação criada', 'notificações criadas')}, ${pluralize(result.data.skipped, 'já notificada', 'já notificadas')}.`,
          )
        },
        onError: (error) => {
          toast.error(error.message)
        },
      },
    )
  }

  return (
    <div className="space-y-4">
      {hideNotified ? null : (
        <Alert variant="warning">
          <CircleAlertIcon />
          <AlertTitle>Revise o impacto antes de notificar</AlertTitle>
          <AlertDescription>
            Escolha o período, desmarque os certificados que não devem receber
            aviso e aprove o envio. Quem aprova fica registrado na não
            conformidade.
          </AlertDescription>
        </Alert>
      )}
      {recall ? <NcReference recall={recall} /> : null}

      <div className="grid gap-4 sm:max-w-md sm:grid-cols-2">
        <Field>
          <FieldLabel>Período — de</FieldLabel>
          <Input
            type="date"
            value={fromValue}
            onChange={(event) => setFromInput(event.target.value)}
            disabled={blocked || sendMutation.isPending}
          />
        </Field>
        <Field>
          <FieldLabel>Período — até</FieldLabel>
          <Input
            type="date"
            value={toValue}
            onChange={(event) => setToInput(event.target.value)}
            disabled={blocked || sendMutation.isPending}
          />
        </Field>
      </div>

      {!impactAvailability.available ? (
        <OperationUnavailableNotice availability={impactAvailability} />
      ) : impactedQuery.isLoading ? (
        <Skeleton className="h-40 w-full rounded-xl" />
      ) : impactedQuery.error ? (
        <p className="text-destructive-foreground text-sm">
          Erro ao carregar certificados afetados: {impactedQuery.error.message}
        </p>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Nenhum certificado{' '}
          {hideNotified ? 'pendente de notificação' : 'afetado'} no período
          selecionado.
        </p>
      ) : (
        <>
          <ImpactedCertificatesTable
            rows={rows}
            excluded={excluded}
            onToggleRow={toggleRow}
            onToggleAll={toggleAll}
            disabled={sendMutation.isPending}
          />
          <p className="text-sm text-muted-foreground">
            <span className="font-mono font-medium tabular-nums text-foreground">
              {selectedJobIds.length}
            </span>{' '}
            {selectedJobIds.length === 1
              ? 'certificado selecionado'
              : 'certificados selecionados'}
            ,{' '}
            <span className="font-mono font-medium tabular-nums text-foreground">
              {selectedCustomers}
            </span>{' '}
            {selectedCustomers === 1 ? 'cliente' : 'clientes'}.
          </p>
        </>
      )}

      {!hideNotified && (impacted?.inFlight.length ?? 0) > 0 ? (
        <InFlightJobsTable rows={impacted?.inFlight ?? []} />
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <ShowForManager>
          <Button
            onClick={() =>
              setConfirm({
                open: true,
                jobIds: selectedJobIds,
                certificates: selectedJobIds.length,
                customers: selectedCustomers,
                from: impacted?.window.from ?? null,
                to: impacted?.window.to ?? null,
              })
            }
            disabled={
              blocked || selectedJobIds.length === 0 || sendMutation.isPending
            }
          >
            {sendMutation.isPending ? (
              <Spinner className="mr-2 size-4" />
            ) : null}
            Aprovar e enviar notificações ({selectedJobIds.length})
          </Button>
          <OperationUnavailableNotice availability={sendAvailability} />
        </ShowForManager>
        <HideFromManager>
          <p className="text-sm text-muted-foreground">
            O envio requer aprovação de um administrador ou responsável.
          </p>
        </HideFromManager>
      </div>

      <Dialog
        open={confirm?.open === true}
        onOpenChange={(open) => {
          // Esc / outside click must not close it while the send is in flight.
          if (!open && sendMutation.isPending) return
          if (!open) {
            setConfirm((current) =>
              current ? { ...current, open: false } : null,
            )
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Aprovar recall</DialogTitle>
            <DialogDescription>
              Serão enviadas notificações para{' '}
              <span className="font-medium text-foreground">
                {pluralize(
                  confirm?.certificates ?? 0,
                  'certificado',
                  'certificados',
                )}
              </span>{' '}
              de{' '}
              <span className="font-medium text-foreground">
                {pluralize(confirm?.customers ?? 0, 'cliente', 'clientes')}
              </span>
              , referentes ao período{' '}
              <span className="font-medium text-foreground">
                {formatStandardDate(confirm?.from ?? null)} –{' '}
                {formatStandardDate(confirm?.to ?? null)}
              </span>
              . O envio registra você como aprovador do lote e fica documentado
              na não conformidade.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setConfirm((current) =>
                  current ? { ...current, open: false } : null,
                )
              }
              disabled={sendMutation.isPending}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmSend}
              disabled={
                sendMutation.isPending || (confirm?.jobIds.length ?? 0) === 0
              }
            >
              {sendMutation.isPending ? (
                <Spinner className="mr-2 size-4" />
              ) : null}
              Aprovar e enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

/**
 * Jobs that still use the recalled standard and have no certificate yet
 * (ISO/IEC 17025 §6.4, §7.10). The API refuses their submission and approval
 * while the standard is not active; a job already generating its certificate
 * was approved before the recall and needs a decision from the laboratory.
 */
function InFlightJobsTable({ rows }: { rows: InFlightRecallJob[] }) {
  return (
    <div className="space-y-2">
      <div>
        <h3 className="text-sm font-medium">
          Calibrações em andamento com este padrão
        </h3>
        <p className="text-sm text-muted-foreground">
          Ainda sem certificado emitido. A aprovação é recusada enquanto o
          padrão estiver fora de tolerância; substitua o padrão na calibração e
          submeta-a novamente. Uma calibração já em geração de certificado foi
          aprovada antes do recall: avalie-a antes de liberar.
        </p>
      </div>
      <ValueTable
        label="Calibrações em andamento com este padrão"
        minWidth="min-w-[36rem]"
      >
        <TableHeader>
          <TableRow>
            <TableHead>Calibração</TableHead>
            <TableHead>Cliente</TableHead>
            <TableHead>Executada em</TableHead>
            <TableHead>Situação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.jobId}>
              <TableCell className="font-mono">
                {row.certificateNumber}
              </TableCell>
              <TableCell>
                <TruncatedText size="md">{row.customer.name}</TruncatedText>
              </TableCell>
              <TableCell className="font-mono tabular-nums">
                {formatStandardDate(row.performedAt)}
              </TableCell>
              <TableCell>
                {JOB_STATUS.is(row.status) ? (
                  <StatusBadge
                    tone={JOB_STATUS.tone(row.status)}
                    description={STATUS_HELP.job[row.status]}
                  >
                    {JOB_STATUS.label(row.status)}
                  </StatusBadge>
                ) : (
                  <StatusBadge tone="neutral">{row.status}</StatusBadge>
                )}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </ValueTable>
    </div>
  )
}

function ImpactedCertificatesTable({
  rows,
  excluded,
  onToggleRow,
  onToggleAll,
  disabled,
}: {
  rows: ImpactedCertificate[]
  excluded: ReadonlySet<number>
  onToggleRow: (jobId: number, checked: boolean) => void
  onToggleAll: (checked: boolean) => void
  disabled: boolean
}) {
  const selectableRows = rows.filter((row) => !row.alreadyNotified)
  const selectedCount = selectableRows.filter(
    (row) => !excluded.has(row.jobId),
  ).length
  const allSelected =
    selectableRows.length > 0 && selectedCount === selectableRows.length

  return (
    <ValueTable
      label="Certificados afetados pelo recall"
      minWidth="min-w-[44rem]"
      scrollY={rows.length > 10}
    >
      <TableHeader>
        <TableRow>
          {/* The checkbox shares the pinned first column with the certificate
              number, so a row scrolled sideways still says which certificate
              the tick sends a recall notice for. */}
          <TableHead>
            <span className="flex items-center gap-2.5">
              <Checkbox
                aria-label="Selecionar todos os certificados"
                checked={allSelected}
                indeterminate={selectedCount > 0 && !allSelected}
                onCheckedChange={(checked) => onToggleAll(checked === true)}
                disabled={disabled || selectableRows.length === 0}
              />
              Certificado
            </span>
          </TableHead>
          <TableHead>Cliente</TableHead>
          <TableHead>E-mail</TableHead>
          <TableHead>Aprovado em</TableHead>
          <TableHead>Situação</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const selectable = !row.alreadyNotified
          const checked = selectable && !excluded.has(row.jobId)
          return (
            <TableRow
              key={row.jobId}
              data-state={checked ? 'selected' : undefined}
              // Already notified: quieter, but still fully legible.
              className={
                row.alreadyNotified ? 'text-muted-foreground' : undefined
              }
            >
              <TableCell>
                <span className="flex items-center gap-2.5">
                  <Checkbox
                    aria-label={`Selecionar certificado ${row.certificateNumber}`}
                    checked={checked}
                    onCheckedChange={(value) =>
                      onToggleRow(row.jobId, value === true)
                    }
                    disabled={disabled || !selectable}
                  />
                  <span className="font-mono">{row.certificateNumber}</span>
                </span>
              </TableCell>
              <TableCell>
                <TruncatedText size="md">{row.customer.name}</TruncatedText>
              </TableCell>
              <TableCell>
                {row.customer.email ?? (
                  <span className="text-muted-foreground">— sem e-mail</span>
                )}
              </TableCell>
              <TableCell className="font-mono tabular-nums">
                {formatStandardDate(row.approvedAt)}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  {row.alreadyNotified ? (
                    <Badge variant="secondary">já notificado</Badge>
                  ) : null}
                  {row.supersededByCertificateNumber ? (
                    <span className="text-xs text-muted-foreground">
                      retificado →{' '}
                      <span className="font-mono">
                        {row.supersededByCertificateNumber}
                      </span>
                    </span>
                  ) : null}
                  {!row.alreadyNotified &&
                  !row.supersededByCertificateNumber ? (
                    <EmptyValue />
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </ValueTable>
  )
}

// ---------------------------------------------------------------------------
// SENT state: approval metadata + counts + per-certificate notification table
// ---------------------------------------------------------------------------

function RecallSentDashboard({
  id,
  recall,
}: {
  id: string
  recall: StandardRecall
}) {
  const addCertificatesAvailability = useOperationAvailability(
    'standards',
    'getImpactedCertificates',
  )
  const [showAdd, setShowAdd] = useState(false)

  return (
    <div className="space-y-5">
      <NcReference recall={recall} />

      <DetailsList>
        <DetailsItem label="Aprovado em" mono>
          {formatInstant(recall.approvedAt, 'date-time')}
        </DetailsItem>
        <DetailsItem label="Aprovado por">{recall.approvedBy}</DetailsItem>
        <DetailsItem label="Período notificado" mono>
          {formatStandardDate(recall.fromDate)} –{' '}
          {formatStandardDate(recall.toDate)}
        </DetailsItem>
      </DetailsList>

      <p
        aria-label="Situação das notificações"
        className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground text-sm"
      >
        <RecallCount value={recall.counts.total} label="no total" />
        <RecallCount value={recall.counts.sent} label="enviadas" />
        <RecallCount
          value={recall.counts.acknowledged}
          label="confirmadas"
          tone={recall.counts.acknowledged > 0 ? 'ok' : undefined}
        />
        <RecallCount
          value={recall.counts.bounced}
          label="rejeitadas (bounce)"
          tone={recall.counts.bounced > 0 ? 'critical' : undefined}
        />
        <RecallCount
          value={recall.counts.missingEmail}
          label="sem e-mail"
          tone={recall.counts.missingEmail > 0 ? 'warning' : undefined}
        />
      </p>

      <RecallNotificationsTable notifications={recall.notifications} />

      <div className="space-y-3">
        <Button
          variant="outline"
          onClick={() => setShowAdd((value) => !value)}
          disabled={!addCertificatesAvailability.available}
        >
          <PlusIcon className="mr-2 size-4" />
          {showAdd ? 'Ocultar novos certificados' : 'Adicionar certificados'}
        </Button>
        <OperationUnavailableNotice
          availability={addCertificatesAvailability}
        />
        {showAdd && addCertificatesAvailability.available ? (
          <div className="border-t pt-4">
            <p className="mb-3 text-sm text-muted-foreground">
              Certificados afetados ainda não notificados. O envio é idempotente
              por certificado — clientes já notificados não recebem duplicatas.
            </p>
            <RecallDraftWizard id={id} recall={recall} hideNotified />
          </div>
        ) : null}
      </div>
    </div>
  )
}

function RecallNotificationsTable({
  notifications,
}: {
  notifications: StandardRecallNotification[]
}) {
  if (notifications.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        Nenhuma notificação registrada neste recall.
      </p>
    )
  }

  return (
    <ValueTable label="Notificações do recall" minWidth="min-w-[52rem]">
      <TableHeader>
        <TableRow>
          <TableHead>Certificado</TableHead>
          <TableHead>Cliente</TableHead>
          <TableHead>E-mail</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Enviada em</TableHead>
          <TableHead>Confirmada em</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {notifications.map((notification) => {
          return (
            <TableRow key={notification.id}>
              <TableCell className="font-mono">
                {notification.certificateNumber}
              </TableCell>
              <TableCell>
                {notification.recipientName ?? <EmptyValue />}
              </TableCell>
              <TableCell>
                {notification.recipientEmail ?? (
                  <span className="text-muted-foreground">— sem e-mail</span>
                )}
              </TableCell>
              <TableCell>
                <div className="flex flex-wrap items-center gap-1.5">
                  <StatusBadge
                    tone={OOT_NOTIFICATION_STATUS.tone(notification.status)}
                  >
                    {OOT_NOTIFICATION_STATUS.label(notification.status)}
                  </StatusBadge>
                  {notification.bounced ? (
                    <Badge variant="error">bounce</Badge>
                  ) : null}
                </div>
              </TableCell>
              <TableCell className="font-mono tabular-nums">
                {formatInstant(notification.sentAt, 'date-time')}
              </TableCell>
              <TableCell>
                <span className="font-mono tabular-nums">
                  {formatInstant(notification.acknowledgedAt, 'date-time')}
                </span>
                {notification.acknowledgedVia ? (
                  <span className="ml-1.5 text-xs text-muted-foreground">
                    via {ACKNOWLEDGED_VIA_LABELS[notification.acknowledgedVia]}
                  </span>
                ) : null}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </ValueTable>
  )
}
