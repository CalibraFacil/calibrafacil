import { useCallback, useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useNavigate } from '@tanstack/react-router'
import {
  Alert02Icon,
  Invoice02Icon,
  PlugSocketIcon,
  SentIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ColumnDef, Row } from '@tanstack/react-table'
import {
  BILLING_READINESS_STATUSES,
  type BillingReadinessItem,
  type BillingReadinessStatus,
  getBillingBlockerOwnerLabel,
  getBillingReadinessStatusLabel,
} from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'

import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { Money, billingReadinessTone } from '@/features/finance/finance-display'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  FinanceDataTable,
  SortHeader,
  type BulkSelection,
} from '@/features/finance/components/finance-data-table'
import { useFinanceBillingReadinessData } from '@/features/finance/queries'
import { useSendBillingReadinessMutation } from '@/features/finance/mutations'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'

/** The API reads the 200 most recently updated orders (`MAX_QUEUE_ROWS`). */
const BILLING_QUEUE_LIMIT = 200

const READINESS_OPTIONS = BILLING_READINESS_STATUSES.map((value) => ({
  value,
  label: getBillingReadinessStatusLabel(value),
}))

function ReadinessStatusBadge({ status }: { status: BillingReadinessStatus }) {
  return (
    <StatusBadge tone={billingReadinessTone(status)}>
      {getBillingReadinessStatusLabel(status)}
    </StatusBadge>
  )
}

/** What stops an order from being billed, who clears it and how. */
function Blockers({ item }: { item: BillingReadinessItem }) {
  if (item.blockers.length === 0) return null
  return (
    <ul className="flex flex-col gap-1.5">
      {item.blockers.map((blocker) => (
        <li key={blocker.code} className="text-xs leading-snug">
          <span className="font-medium text-destructive-foreground">
            {blocker.label}
          </span>
          <span className="text-muted-foreground">
            {' '}
            · {getBillingBlockerOwnerLabel(blocker.owner)}: {blocker.fixAction}
          </span>
        </li>
      ))}
    </ul>
  )
}

type SendRequest = {
  ids: number[]
  label: string
  /** Set for a request over the table selection: the refused stay selected. */
  selection?: BulkSelection
}

/** What the dialog names: the one order, or the count with a real plural. */
function sendLabel(items: ReadonlyArray<BillingReadinessItem>) {
  const [only] = items
  if (items.length === 1 && only) {
    return `${only.serviceOrderNumber} · ${only.customer.name}`
  }
  return `${formatNumber(items.length)} ordens`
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
      header: ({ column }) => <SortHeader column={column} title="Ordem" />,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="font-medium">{row.original.customer.name}</span>
          <span className="text-muted-foreground text-xs">
            <span className="font-mono">{row.original.serviceOrderNumber}</span>{' '}
            · {row.original.unit.name}
          </span>
        </div>
      ),
    },
    {
      id: 'status',
      accessorFn: (row) => row.readinessStatus,
      header: 'Situação',
      filterFn: 'arrIncludesSome',
      meta: { label: 'Situação' },
      cell: ({ row }) => (
        <div className="flex max-w-md flex-col items-start gap-1.5">
          <ReadinessStatusBadge status={row.original.readinessStatus} />
          <Blockers item={row.original} />
        </div>
      ),
    },
    {
      id: 'completedAt',
      accessorFn: (row) => row.completedAt ?? '',
      header: ({ column }) => <SortHeader column={column} title="Concluída" />,
      meta: { label: 'Concluída' },
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums text-muted-foreground">
          {formatFinanceDate(row.original.completedAt)}
        </span>
      ),
    },
    {
      id: 'amount',
      accessorFn: (row) => row.amountCents,
      header: ({ column }) => (
        <SortHeader column={column} title="Valor" numeric />
      ),
      meta: { label: 'Valor', numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.amountCents}
          currency={row.original.currency}
        />
      ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">Ações</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) =>
        row.original.readinessStatus === 'READY' && canSend ? (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onSend(row.original)}
            >
              Enviar
            </Button>
          </div>
        ) : null,
    },
  ]
}

export function FinanceBillingReadinessPage({
  statusFilter,
}: {
  statusFilter?: string
}) {
  const navigate = useNavigate()
  const queueQuery = useFinanceBillingReadinessData()
  const sendMutation = useSendBillingReadinessMutation()
  const [request, setRequest] = useState<SendRequest | null>(null)
  const [query, setQuery] = useState('')

  const data = queueQuery.data
  const items = useMemo(() => data?.data ?? [], [data])
  const canSend = data?.billing.integrationState === 'connected'

  function setStatus(value: string) {
    void navigate({
      to: '/dashboard/finance/billing-readiness',
      search: { status: value === 'all' ? undefined : value },
      replace: true,
    })
  }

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
          }),
      }),
    [canSend],
  )

  const totals = useMemo(() => {
    const by = (status: BillingReadinessStatus) => {
      const rows = items.filter((item) => item.readinessStatus === status)
      return {
        count: rows.length,
        cents: rows.reduce((sum, item) => sum + item.amountCents, 0),
      }
    }
    return { ready: by('READY'), blocked: by('BLOCKED'), sent: by('SENT') }
  }, [items])

  const activeFilter =
    statusFilter && BILLING_READINESS_STATUSES.some((s) => s === statusFilter)
      ? statusFilter
      : 'all'

  return (
    <PageContainer>
      <PageHeader
        title="Pronto para faturar"
        description="Trabalho concluído aguardando faturamento: resolva os bloqueios e envie as ordens prontas."
      />

      {data && !canSend ? (
        <Alert variant="warning">
          <HugeiconsIcon icon={PlugSocketIcon} />
          <AlertTitle>Envio ao financeiro indisponível</AlertTitle>
          <AlertDescription>
            Conecte uma integração financeira para enviar as ordens prontas.
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              render={<Link to="/dashboard/settings/integrations" />}
            >
              Abrir integrações
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {queueQuery.isError ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>
            Não foi possível carregar a fila de faturamento.
          </AlertTitle>
          <AlertDescription>
            {queueQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={queueQuery.isFetching}
              onClick={() => void queueQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {data ? (
            <StatStrip columns={3} aria-label="Resumo da fila de faturamento">
              <SignalTile
                label="Prontas para faturar"
                tone={totals.ready.count > 0 ? 'info' : 'neutral'}
                value={formatFinanceMoney(totals.ready.cents)}
                hint={`${formatNumber(totals.ready.count)} ${totals.ready.count === 1 ? 'ordem' : 'ordens'}`}
                render={
                  <Link
                    to="/dashboard/finance/billing-readiness"
                    search={{ status: 'READY' }}
                  />
                }
              />
              <SignalTile
                label="Bloqueadas"
                tone={totals.blocked.count > 0 ? 'critical' : 'neutral'}
                value={formatFinanceMoney(totals.blocked.cents)}
                hint={
                  totals.blocked.count > 0
                    ? `${formatNumber(totals.blocked.count)} ${totals.blocked.count === 1 ? 'ordem' : 'ordens'} aguardando correção`
                    : 'nenhuma ordem bloqueada'
                }
                render={
                  <Link
                    to="/dashboard/finance/billing-readiness"
                    search={{ status: 'BLOCKED' }}
                  />
                }
              />
              <SignalTile
                label="Enviadas ao financeiro"
                tone={totals.sent.count > 0 ? 'ok' : 'neutral'}
                value={formatFinanceMoney(totals.sent.cents)}
                hint={`${formatNumber(totals.sent.count)} ${totals.sent.count === 1 ? 'ordem' : 'ordens'}`}
                render={
                  <Link
                    to="/dashboard/finance/billing-readiness"
                    search={{ status: 'SENT' }}
                  />
                }
              />
            </StatStrip>
          ) : null}

          {data ? (
            <p className="-mt-3 text-muted-foreground text-xs">
              Os valores somam as ordens carregadas: as {BILLING_QUEUE_LIMIT}{' '}
              atualizadas mais recentemente.
            </p>
          ) : null}

          <FinanceDataTable
            columns={columns}
            data={items}
            isLoading={queueQuery.isPending}
            getRowId={(row) => String(row.serviceOrderId)}
            searchPlaceholder="Buscar por cliente ou OS…"
            search={query}
            onSearchChange={setQuery}
            primaryFilter={{
              columnId: 'status',
              options: READINESS_OPTIONS,
              ariaLabel: 'Filtrar por situação',
              value: activeFilter,
              onValueChange: setStatus,
            }}
            initialSorting={[{ id: 'completedAt', desc: true }]}
            enableRowSelection={canSelectRow}
            itemNoun={['ordem', 'ordens']}
            mobileLabel="Ordens"
            emptyIcon={Invoice02Icon}
            emptyState="Nenhuma ordem aguardando faturamento"
            emptyDescription="Quando uma calibração for aprovada e a ordem concluída, ela aparece aqui para ser faturada."
            renderMobileRow={(item) => (
              <li className="flex flex-col gap-1.5 px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 font-medium text-sm">
                    {item.customer.name}
                  </span>
                  <ReadinessStatusBadge status={item.readinessStatus} />
                </div>
                <span className="text-muted-foreground text-xs">
                  <span className="font-mono">{item.serviceOrderNumber}</span> ·{' '}
                  {item.unit.name} · concluída{' '}
                  {formatFinanceDate(item.completedAt)}
                </span>
                <Blockers item={item} />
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
                        })
                      }
                    >
                      Enviar
                    </Button>
                  ) : null}
                </div>
              </li>
            )}
            bulkActions={(selected, selection) => (
              <Button
                size="sm"
                onClick={() =>
                  setRequest({
                    ids: selected.map((item) => item.serviceOrderId),
                    label: sendLabel(selected),
                    selection,
                  })
                }
              >
                <HugeiconsIcon icon={SentIcon} />
                Enviar ao financeiro ({formatNumber(selected.length)})
              </Button>
            )}
          />
        </>
      )}

      <ConfirmActionDialog
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) setRequest(null)
        }}
        title={`Enviar ${request?.label ?? 'a ordem'} ao financeiro?`}
        description={
          request && request.ids.length > 1
            ? 'As ordens saem da fila de prontas, ganham um documento de cobrança e seguem para a integração financeira. Uma ordem que falhar continua na fila, selecionada, e o motivo aparece no aviso.'
            : 'A ordem sai da fila de prontas, ganha um documento de cobrança e segue para a integração financeira. Se falhar, continua na fila e o motivo aparece no aviso.'
        }
        confirmLabel={
          request && request.ids.length > 1 ? 'Enviar ordens' : 'Enviar ordem'
        }
        pending={sendMutation.isPending}
        onConfirm={confirmSend}
        finalFocus={() => focusListSearch() ?? true}
      />
    </PageContainer>
  )
}
