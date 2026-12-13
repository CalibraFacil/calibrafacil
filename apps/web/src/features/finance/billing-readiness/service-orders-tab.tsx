import { useCallback, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { PlugIcon, ReceiptTextIcon, SendIcon } from 'lucide-react'
import type { ColumnDef, Row } from '@tanstack/react-table'
import { plural, t } from '@lingui/core/macro'
import {
  BILLING_READINESS_STATUSES,
  type BillingReadinessItem,
  type BillingReadinessStatus,
  getBillingBlockerOwnerLabel,
  getBillingReadinessStatusLabel,
} from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import { formatFinanceDate } from '@/lib/finance-formatters'
import { Money, billingReadinessTone } from '@/features/finance/finance-display'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { cn } from '@calibra-facil/ui/utils'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { TruncatedText, TwoLineCell } from '@calibra-facil/ui/table-cells'
import { FinanceDateCell } from '@/features/finance/components/finance-cells'
import {
  FinanceDataTable,
  SortHeader,
  type BulkSelection,
} from '@/features/finance/components/finance-data-table'
import { useSendBillingReadinessMutation } from '@/features/finance/mutations'
import { orderCalibrationsLabel } from './model'
import { BillingLinesList } from '@/features/finance/billing-lines'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'

function readinessOptions() {
  return BILLING_READINESS_STATUSES.map((value) => ({
    value,
    label: translateUiText(getBillingReadinessStatusLabel(value)),
  }))
}

function ReadinessStatusBadge({ status }: { status: BillingReadinessStatus }) {
  return (
    <StatusBadge tone={billingReadinessTone(status)}>
      {translateUiText(getBillingReadinessStatusLabel(status))}
    </StatusBadge>
  )
}

/**
 * The blockers on one line of a table row: the first one, how many more, and
 * every one (who clears it and how) in the tooltip.
 */
function BlockersLine({ item }: { item: BillingReadinessItem }) {
  const [first, ...rest] = item.blockers
  if (!first) return null
  const full = item.blockers
    .map(
      (blocker) =>
        `${blocker.label} · ${translateUiText(getBillingBlockerOwnerLabel(blocker.owner))}: ${blocker.fixAction}`,
    )
    .join('; ')
  return (
    <TruncatedText size="md" text={full}>
      <span className="font-medium text-destructive-foreground">
        {first.label}
      </span>
      {rest.length > 0 ? ` +${formatNumber(rest.length)}` : null}
      <span>
        {' '}
        · {translateUiText(getBillingBlockerOwnerLabel(first.owner))}
      </span>
    </TruncatedText>
  )
}

/**
 * A check before "Enviar" that does not block it (the quote may already
 * charge a calibration of the order), on one line of the row.
 */
function WarningsLine({ item }: { item: BillingReadinessItem }) {
  const [first] = item.warnings
  if (!first) return null
  return (
    <TruncatedText size="md" text={first.label}>
      <span className="font-medium text-warning-foreground">{first.label}</span>
    </TruncatedText>
  )
}

/** What stops an order from being billed, who clears it and how. */
function Blockers({ item }: { item: BillingReadinessItem }) {
  if (item.blockers.length === 0) return null
  return (
    <ul className="flex flex-col gap-1.5">
      {item.blockers.map((blocker) => (
        // One code can repeat (each calibration billed elsewhere names its
        // own document), so the label is part of the key.
        <li
          key={`${blocker.code}:${blocker.label}`}
          className="text-xs leading-snug"
        >
          <span className="font-medium text-destructive-foreground">
            {blocker.label}
          </span>
          <span className="text-muted-foreground">
            {' '}
            · {translateUiText(
              getBillingBlockerOwnerLabel(blocker.owner),
            )}: {blocker.fixAction}
          </span>
        </li>
      ))}
    </ul>
  )
}

/**
 * What the send will charge, before it is confirmed: "Enviar" issues each
 * order's document at once (no draft to review), so the dialog is the review.
 * One order lists its lines; several list each order's lines under its number.
 */
function SendPreview({
  items,
}: {
  items: ReadonlyArray<BillingReadinessItem>
}) {
  const [only] = items
  if (items.length === 1 && only) {
    return <BillingLinesList lines={only.lines} warnings={only.warnings} />
  }
  return (
    <div className="flex max-h-72 flex-col gap-4 overflow-y-auto">
      {items.map((item) => (
        <PreviewSection key={item.serviceOrderId} item={item} />
      ))}
    </div>
  )
}

function PreviewSection({ item }: { item: BillingReadinessItem }) {
  const serviceOrderNumber = item.serviceOrderNumber
  return (
    <section
      aria-label={t`Cobrança da ${serviceOrderNumber}`}
      className="flex flex-col gap-1.5"
    >
      <h3 className="font-medium font-mono text-sm">
        {item.serviceOrderNumber}
      </h3>
      <BillingLinesList lines={item.lines} warnings={item.warnings} />
    </section>
  )
}

type SendRequest = {
  ids: number[]
  label: string
  /** The orders sent: the dialog lists what each one's document charges. */
  items: BillingReadinessItem[]
  /** Set for a request over the table selection: the refused stay selected. */
  selection?: BulkSelection
}

/** What the dialog names: the one order, or the count with a real plural. */
function sendLabel(items: ReadonlyArray<BillingReadinessItem>) {
  const [only] = items
  if (items.length === 1 && only) {
    return `${only.serviceOrderNumber} · ${only.customer.name}`
  }
  const count = items.length
  return plural(count, { 0: '0 ordens', one: '# ordem', other: '# ordens' })
}

/** " · 2 calibrações": what the order's document charges besides its quote. */
function calibrationsSuffix(item: BillingReadinessItem) {
  const label = orderCalibrationsLabel(item.certificateRefs)
  return label ? ` · ${label}` : null
}

function makeReadinessColumns({
  onSend,
  canSend,
}: {
  onSend: (item: BillingReadinessItem) => void
  canSend: boolean
}): ColumnDef<BillingReadinessItem, unknown>[] {
  return [
    {
      id: 'customer',
      accessorFn: (row) => `${row.customer.name} ${row.serviceOrderNumber}`,
      header: ({ column }) => <SortHeader column={column} title={t`Ordem`} />,
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          truncate="md"
          primary={
            <span className="font-medium">{row.original.customer.name}</span>
          }
          secondary={
            <>
              <span className="font-mono">
                {row.original.serviceOrderNumber}
              </span>{' '}
              · {row.original.unit.name}
              {calibrationsSuffix(row.original)}
            </>
          }
        />
      ),
    },
    {
      id: 'status',
      accessorFn: (row) => row.readinessStatus,
      header: t`Situação`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Situação` },
      cell: ({ row }) => (
        <TwoLineCell
          primary={
            <ReadinessStatusBadge status={row.original.readinessStatus} />
          }
          secondary={
            row.original.blockers.length > 0 ? (
              <BlockersLine item={row.original} />
            ) : row.original.warnings.length > 0 ? (
              <WarningsLine item={row.original} />
            ) : null
          }
        />
      ),
    },
    {
      id: 'completedAt',
      accessorFn: (row) => row.completedAt ?? '',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Concluída`} />
      ),
      meta: { label: t`Concluída` },
      cell: ({ row }) => <FinanceDateCell value={row.original.completedAt} />,
    },
    {
      id: 'amount',
      accessorFn: (row) => row.amountCents,
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.amountCents}
          currency={row.original.currency}
        />
      ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">{t`Ações`}</span>,
      meta: { align: 'end' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) =>
        row.original.readinessStatus === 'READY' && canSend ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onSend(row.original)}
          >
            {t`Enviar`}
          </Button>
        ) : null,
    },
  ]
}

/**
 * "Ordens de serviço": the orders the readiness queue reads, by situation,
 * with their blockers; ready ones go to the financial integration.
 */
export function ServiceOrdersTab({
  items,
  isLoading,
  integrationConnected,
  statusFilter,
  onStatusChange,
}: {
  items: BillingReadinessItem[]
  isLoading: boolean
  /** `false` once the queue loaded and no integration is connected. */
  integrationConnected: boolean | undefined
  statusFilter?: string
  onStatusChange: (status: string | undefined) => void
}) {
  const sendMutation = useSendBillingReadinessMutation()
  const [request, setRequest] = useState<SendRequest | null>(null)
  const [query, setQuery] = useState('')
  const canSend = integrationConnected === true
  const requestLabel = request?.label ?? t`a ordem`

  function confirmSend() {
    if (!request) return
    sendMutation.mutate(request.ids, {
      onSuccess: ({ outcome }) => {
        // A total failure keeps the dialog and the selection for a retry. A
        // partial one closes it and leaves only the refused orders selected.
        if (outcome.ok === 0) return
        request.selection?.keepOnly(outcome.failedIds.map(String))
        setRequest(null)
      },
    })
  }

  // A stable reference: a new function each render would rebuild the table's
  // column model.
  const canSelectRow = useCallback(
    (row: Row<BillingReadinessItem>) =>
      canSend && row.original.readinessStatus === 'READY',
    [canSend],
  )

  const columns = useMemo(
    () =>
      makeReadinessColumns({
        canSend,
        onSend: (item) =>
          setRequest({
            ids: [item.serviceOrderId],
            label: `${item.serviceOrderNumber} · ${item.customer.name}`,
            items: [item],
          }),
      }),
    [canSend],
  )

  const activeFilter =
    statusFilter && BILLING_READINESS_STATUSES.some((s) => s === statusFilter)
      ? statusFilter
      : 'all'

  return (
    <>
      {integrationConnected === false ? (
        <Alert variant="warning">
          <PlugIcon />
          <AlertTitle>{t`Envio ao financeiro indisponível`}</AlertTitle>
          <AlertDescription>
            {t`Conecte uma integração financeira para enviar as ordens prontas.`}
            <Link
              to="/dashboard/settings/integrations"
              className={cn(
                buttonVariants({ variant: 'outline', size: 'sm' }),
                'w-fit',
              )}
            >
              {t`Abrir integrações`}
            </Link>
          </AlertDescription>
        </Alert>
      ) : null}

      <FinanceDataTable
        columns={columns}
        data={items}
        isLoading={isLoading}
        getRowId={(row) => String(row.serviceOrderId)}
        searchPlaceholder={t`Buscar por cliente ou OS…`}
        search={query}
        onSearchChange={setQuery}
        primaryFilter={{
          columnId: 'status',
          options: readinessOptions(),
          ariaLabel: t`Filtrar por situação`,
          value: activeFilter,
          onValueChange: (value) =>
            onStatusChange(value === 'all' ? undefined : value),
        }}
        initialSorting={[{ id: 'completedAt', desc: true }]}
        enableRowSelection={canSelectRow}
        itemNoun={[t`ordem`, t`ordens`]}
        density="rich"
        mobileLabel={t`Ordens`}
        emptyIcon={ReceiptTextIcon}
        emptyState={t`Nenhuma ordem aguardando faturamento`}
        emptyDescription={t`Quando uma calibração for aprovada e a ordem concluída, ela aparece aqui para ser faturada.`}
        renderMobileRow={(item) => {
          const completedDate = formatFinanceDate(item.completedAt)
          const completedOn = t`concluída ${completedDate}`
          return (
            <li className="flex flex-col gap-1.5 px-3.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 font-medium text-sm">
                  {item.customer.name}
                </span>
                <ReadinessStatusBadge status={item.readinessStatus} />
              </div>
              <span className="text-muted-foreground text-xs">
                <span className="font-mono">{item.serviceOrderNumber}</span> ·{' '}
                {item.unit.name}
                {calibrationsSuffix(item)} · {completedOn}
              </span>
              <Blockers item={item} />
              {item.blockers.length === 0 ? <WarningsLine item={item} /> : null}
              <div className="mt-1 flex items-center justify-between gap-2">
                <Money
                  cents={item.amountCents}
                  currency={item.currency}
                  className="font-medium"
                />
                {item.readinessStatus === 'READY' && canSend ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setRequest({
                        ids: [item.serviceOrderId],
                        label: `${item.serviceOrderNumber} · ${item.customer.name}`,
                        items: [item],
                      })
                    }
                  >
                    {t`Enviar`}
                  </Button>
                ) : null}
              </div>
            </li>
          )
        }}
        bulkActions={(selected, selection) => {
          const selectedCount = formatNumber(selected.length)
          return (
            <Button
              size="sm"
              onClick={() =>
                setRequest({
                  ids: selected.map((item) => item.serviceOrderId),
                  label: sendLabel(selected),
                  items: selected,
                  selection,
                })
              }
            >
              <SendIcon />
              {t`Enviar ao financeiro (${selectedCount})`}
            </Button>
          )
        }}
      />

      <ConfirmActionDialog
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) setRequest(null)
        }}
        title={t`Enviar ${requestLabel} ao financeiro?`}
        description={
          request && request.ids.length > 1
            ? t`As ordens saem da fila de prontas, ganham um documento de cobrança e seguem para a integração financeira. Uma ordem que falhar continua na fila, selecionada, e o motivo aparece no aviso.`
            : t`A ordem sai da fila de prontas, ganha um documento de cobrança e segue para a integração financeira. Se falhar, continua na fila e o motivo aparece no aviso.`
        }
        confirmLabel={
          request && request.ids.length > 1 ? t`Enviar ordens` : t`Enviar ordem`
        }
        pending={sendMutation.isPending}
        onConfirm={confirmSend}
        finalFocus={() => focusListSearch() ?? true}
      >
        <SendPreview items={request?.items ?? []} />
      </ConfirmActionDialog>
    </>
  )
}
