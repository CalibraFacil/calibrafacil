import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Alert02Icon,
  Invoice02Icon,
  PlusSignIcon,
  SentIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import {
  type FinancialPaymentMethod,
  BILLING_DOCUMENT_EXPORT_STATUS,
  BILLING_DOCUMENT_STATUS,
  FINANCIAL_PAYMENT_METHODS,
  RECEIVABLE_INSTALLMENT_STATUS,
} from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'

import {
  BillingDocumentStatusBadge,
  ExportStatusBadge,
} from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import {
  Money,
  billingDocumentToneOf,
  installmentToneOf,
} from '@/features/finance/finance-display'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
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
import { Field, FieldGroup, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'
import { Textarea } from '@calibra-facil/ui/textarea'
import {
  FinanceDataTable,
  SortHeader,
  type BulkSelection,
  type FacetConfig,
} from '@/features/finance/components/finance-data-table'
import {
  useFinanceDocumentsData,
  useFinanceReceiptsData,
} from '@/features/finance/queries'
import {
  useBulkExportErpDocumentsMutation,
  useBulkIssueDocumentsMutation,
  useReceiveInstallmentMutation,
} from '@/features/finance/mutations'
import type {
  BillingDocumentListItem,
  ReceiptRow,
} from '@/features/finance/types'
import {
  defaultReceivedAt,
  receivedAtPayload,
} from '@/features/finance/date-defaults'
import type { ReceivablesSearch } from '@/features/finance/receivables/receivables-search'
import { toastBulkOutcome } from '@/features/finance/bulk-outcome'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'
import { StackedRow } from '@/shared/stacked-rows'

// Display order of the picker; the vocabulary is FINANCIAL_PAYMENT_METHODS.
const PAYMENT_METHODS: readonly FinancialPaymentMethod[] = [
  'BANK_TRANSFER',
  'PIX',
  'BOLETO',
  'CREDIT_CARD',
  'CASH',
  'OTHER',
]

const PAYMENT_METHOD_LABELS: Record<FinancialPaymentMethod, string> = {
  BANK_TRANSFER: 'Transferência bancária',
  PIX: 'Pix',
  BOLETO: 'Boleto',
  CREDIT_CARD: 'Cartão de crédito',
  CASH: 'Dinheiro',
  OTHER: 'Outro',
}

function parsePaymentMethod(value: string): FinancialPaymentMethod {
  return (
    FINANCIAL_PAYMENT_METHODS.find((method) => method === value) ??
    'BANK_TRANSFER'
  )
}

type BulkKind = 'issue' | 'export'

type BulkRequest = {
  kind: BulkKind
  ids: number[]
  selection: BulkSelection
}

const BULK_COPY: Record<
  BulkKind,
  {
    title: (count: number) => string
    description: string
    confirm: (count: number) => string
    toast: Parameters<typeof toastBulkOutcome>[1]
  }
> = {
  issue: {
    title: (count) =>
      `Emitir ${formatNumber(count)} ${count === 1 ? 'documento' : 'documentos'}?`,
    description:
      'Os rascunhos passam a emitidos, com número e parcelas geradas. Depois de emitidos, vencimento, desconto e itens não podem mais ser editados; só é possível anular.',
    confirm: (count) =>
      count === 1 ? 'Emitir documento' : 'Emitir documentos',
    toast: {
      done: ['documento emitido', 'documentos emitidos'],
      noun: ['documento', 'documentos'],
      failure: 'Não foi possível emitir',
    },
  },
  export: {
    title: (count) =>
      `Enviar ${formatNumber(count)} ${count === 1 ? 'documento' : 'documentos'} ao ERP?`,
    description:
      'Os documentos emitidos são enviados à integração financeira e passam a constar como exportados. Um envio com falha continua na fila para nova tentativa.',
    confirm: (count) =>
      count === 1 ? 'Enviar documento' : 'Enviar documentos',
    toast: {
      done: ['documento enviado ao ERP', 'documentos enviados ao ERP'],
      noun: ['documento', 'documentos'],
      failure: 'Não foi possível enviar',
    },
  },
}

const EXPORT_FACETS: FacetConfig[] = [
  {
    columnId: 'exportStatus',
    title: 'ERP',
    options: BILLING_DOCUMENT_EXPORT_STATUS.options,
  },
]

const documentColumns: ColumnDef<BillingDocumentListItem, unknown>[] = [
  {
    accessorKey: 'documentNumber',
    id: 'documentNumber',
    header: 'Documento',
    enableHiding: false,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <Link
          to="/dashboard/finance/documents/$id"
          params={{ id: row.original.publicId }}
          className="w-fit whitespace-nowrap font-medium font-mono text-[0.8125rem] hover:underline"
        >
          {row.original.documentNumber ?? `Rascunho #${row.original.id}`}
        </Link>
        <span className="text-muted-foreground text-xs">
          {row.original.unitName}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'customerName',
    id: 'customerName',
    header: ({ column }) => <SortHeader column={column} title="Cliente" />,
    meta: { label: 'Cliente' },
  },
  {
    accessorKey: 'status',
    id: 'status',
    header: 'Status',
    filterFn: 'arrIncludesSome',
    meta: { label: 'Status' },
    cell: ({ row }) => (
      <BillingDocumentStatusBadge status={row.original.status} />
    ),
  },
  {
    accessorKey: 'exportStatus',
    id: 'exportStatus',
    header: 'ERP',
    filterFn: 'arrIncludesSome',
    meta: { label: 'Envio ao ERP' },
    cell: ({ row }) =>
      row.original.status === 'DRAFT' || row.original.status === 'VOID' ? (
        <span className="text-muted-foreground/72">—</span>
      ) : (
        <ExportStatusBadge status={row.original.exportStatus} />
      ),
  },
  {
    accessorKey: 'dueDate',
    id: 'dueDate',
    header: ({ column }) => <SortHeader column={column} title="Vencimento" />,
    meta: { label: 'Vencimento' },
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatFinanceDate(row.original.dueDate)}
      </span>
    ),
  },
  {
    accessorKey: 'totalCents',
    id: 'totalCents',
    header: ({ column }) => (
      <SortHeader column={column} title="Valor" numeric />
    ),
    meta: { label: 'Valor', numeric: true },
    cell: ({ row }) => (
      <Money
        cents={row.original.totalCents}
        currency={row.original.currency}
        tone={
          row.original.status === 'OVERDUE'
            ? billingDocumentToneOf(row.original.status)
            : 'neutral'
        }
      />
    ),
  },
]

function makeInstallmentColumns(
  onReceive: (row: ReceiptRow) => void,
): ColumnDef<ReceiptRow, unknown>[] {
  return [
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: 'Documento',
      enableHiding: false,
      cell: ({ row }) => (
        <span className="whitespace-nowrap font-medium font-mono text-[0.8125rem]">
          {row.original.documentNumber ??
            `Documento #${row.original.documentId}`}
        </span>
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title="Cliente" />,
      meta: { label: 'Cliente' },
    },
    {
      accessorKey: 'installmentStatus',
      id: 'installmentStatus',
      header: 'Situação',
      filterFn: 'arrIncludesSome',
      meta: { label: 'Situação' },
      cell: ({ row }) => {
        const status =
          RECEIVABLE_INSTALLMENT_STATUS.parse(row.original.installmentStatus) ??
          'OPEN'
        return (
          <StatusBadge tone={RECEIVABLE_INSTALLMENT_STATUS.tone(status)}>
            {RECEIVABLE_INSTALLMENT_STATUS.label(status)}
          </StatusBadge>
        )
      },
    },
    {
      accessorKey: 'dueDate',
      id: 'dueDate',
      header: ({ column }) => <SortHeader column={column} title="Vencimento" />,
      meta: { label: 'Vencimento' },
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatFinanceDate(row.original.dueDate)}
        </span>
      ),
    },
    {
      accessorKey: 'amountCents',
      id: 'amountCents',
      header: ({ column }) => (
        <SortHeader column={column} title="Valor" numeric />
      ),
      meta: { label: 'Valor', numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.amountCents}
          tone={
            row.original.installmentStatus === 'OVERDUE'
              ? installmentToneOf(row.original.installmentStatus)
              : 'neutral'
          }
        />
      ),
    },
    {
      id: 'receivedAt',
      accessorFn: (row) => row.paidAt ?? '',
      header: 'Recebimento',
      meta: { label: 'Recebimento' },
      cell: ({ row }) =>
        row.original.paidAt ? (
          <span className="whitespace-nowrap text-muted-foreground tabular-nums">
            {formatFinanceDate(row.original.paidAt)}
            {row.original.paymentMethod
              ? ` · ${PAYMENT_METHOD_LABELS[row.original.paymentMethod]}`
              : ''}
          </span>
        ) : (
          <span className="text-muted-foreground/72">—</span>
        ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">Ações</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const status = row.original.installmentStatus
        if (status !== 'OPEN' && status !== 'OVERDUE') return null
        return (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onReceive(row.original)}
            >
              Registrar baixa
            </Button>
          </div>
        )
      },
    },
  ]
}

export function FinanceReceivablesPage({
  search,
}: {
  search: ReceivablesSearch
}) {
  const navigate = useNavigate()
  const tab = search.tab ?? 'documentos'

  /** Writes one search param, dropping it when empty; filters reset nothing else. */
  function setParam(patch: Partial<ReceivablesSearch>) {
    void navigate({
      to: '/dashboard/finance/receivables',
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
    })
  }

  function setTab(next: string) {
    void navigate({
      to: '/dashboard/finance/receivables',
      // The status filters belong to their tab: switching drops the other's.
      search: {
        tab: next === 'recebimentos' ? 'recebimentos' : 'documentos',
        query: search.query,
      },
    })
  }

  // The ERP facet lives in the URL (`export=FAILED,NOT_EXPORTED`): shareable,
  // and kept across a reload like the other filters.
  const exportParam = search.export ?? ''
  const facetFilters = useMemo<ColumnFiltersState>(
    () =>
      exportParam
        ? [{ id: 'exportStatus', value: exportParam.split(',') }]
        : [],
    [exportParam],
  )
  function setExportFacet(filters: ColumnFiltersState) {
    const value = filters.find((entry) => entry.id === 'exportStatus')?.value
    const values = Array.isArray(value)
      ? value.filter((entry) => typeof entry === 'string')
      : []
    setParam({ export: values.length > 0 ? values.join(',') : undefined })
  }

  const documentsQuery = useFinanceDocumentsData({ search: '' })
  const receiptsQuery = useFinanceReceiptsData()

  const bulkIssue = useBulkIssueDocumentsMutation()
  const bulkExport = useBulkExportErpDocumentsMutation()
  const receiveMutation = useReceiveInstallmentMutation()

  const [bulk, setBulk] = useState<BulkRequest | null>(null)
  const bulkPending = bulkIssue.isPending || bulkExport.isPending
  const [receiptRow, setReceiptRow] = useState<ReceiptRow | null>(null)
  // The last parcel the dialog showed: its text stays while the dialog closes.
  const [shownRow, setShownRow] = useState<ReceiptRow | null>(null)
  const [paymentMethod, setPaymentMethod] =
    useState<FinancialPaymentMethod>('BANK_TRANSFER')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [receivedAt, setReceivedAt] = useState(defaultReceivedAt())

  const documents = documentsQuery.data?.data ?? []
  const installments = receiptsQuery.data?.data ?? []

  const openReceipt = useCallback((row: ReceiptRow) => {
    setReceiptRow(row)
    setShownRow(row)
    setPaymentMethod('BANK_TRANSFER')
    setReference('')
    setNotes('')
    setReceivedAt(defaultReceivedAt())
  }, [])

  const installmentColumns = useMemo(
    () => makeInstallmentColumns(openReceipt),
    [openReceipt],
  )

  function submitReceipt() {
    if (!receiptRow) return
    const receivedAtInstant = receivedAtPayload(receivedAt)
    if (!receivedAtInstant) return
    receiveMutation.mutate(
      {
        installmentId: receiptRow.installmentId,
        amountCents: receiptRow.amountCents,
        paymentMethod,
        reference,
        notes,
        receivedAt: receivedAtInstant,
      },
      { onSuccess: () => setReceiptRow(null) },
    )
  }

  async function confirmBulk() {
    if (!bulk) return
    const copy = BULK_COPY[bulk.kind]
    const outcome = await (
      bulk.kind === 'issue' ? bulkIssue : bulkExport
    ).mutateAsync(bulk.ids)
    toastBulkOutcome(outcome, copy.toast)
    // A total failure keeps the dialog and the selection for a retry. A partial
    // one closes it and leaves only the refused documents selected.
    if (outcome.ok > 0) {
      bulk.selection.keepOnly(outcome.failedIds.map(String))
      setBulk(null)
    }
  }

  const overdueCents = installments
    .filter((row) => row.installmentStatus === 'OVERDUE')
    .reduce((sum, row) => sum + row.amountCents, 0)
  const loaded =
    documentsQuery.data !== undefined && receiptsQuery.data !== undefined
  const meta: PageMetaItem[] | undefined = loaded
    ? [
        {
          label: `${formatNumber(documents.length)} ${documents.length === 1 ? 'documento' : 'documentos'}`,
        },
        {
          label: `${formatNumber(installments.length)} ${installments.length === 1 ? 'parcela' : 'parcelas'}`,
        },
        ...(overdueCents > 0
          ? [
              {
                tone: 'critical' as const,
                label: `${formatFinanceMoney(overdueCents)} em atraso`,
              },
            ]
          : []),
      ]
    : undefined

  const activeError =
    tab === 'documentos' ? documentsQuery.error : receiptsQuery.error
  const activeQuery = tab === 'documentos' ? documentsQuery : receiptsQuery

  return (
    <PageContainer>
      <PageHeader
        title="Recebíveis"
        description={
          meta ? undefined : 'Documentos de cobrança e as parcelas a receber.'
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/finance/documents/new" />}>
            <HugeiconsIcon icon={PlusSignIcon} />
            Nova cobrança
          </Button>
        }
        tabs={
          <PageTabs
            value={tab}
            onValueChange={setTab}
            aria-label="Visões dos recebíveis"
            items={[
              {
                value: 'documentos',
                label: 'Documentos',
                count: documentsQuery.data ? documents.length : undefined,
              },
              {
                value: 'recebimentos',
                label: 'Parcelas',
                count: receiptsQuery.data ? installments.length : undefined,
              },
            ]}
          />
        }
      />

      {activeError ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>
            {tab === 'documentos'
              ? 'Não foi possível carregar os documentos.'
              : 'Não foi possível carregar as parcelas.'}
          </AlertTitle>
          <AlertDescription>
            {activeError.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={activeQuery.isFetching}
              onClick={() => void activeQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : tab === 'documentos' ? (
        <FinanceDataTable
          key="docs"
          columns={documentColumns}
          data={documents}
          isLoading={documentsQuery.isPending}
          getRowId={(row) => String(row.id)}
          searchPlaceholder="Buscar por cliente ou número…"
          search={search.query ?? ''}
          onSearchChange={(query) => setParam({ query: query || undefined })}
          primaryFilter={{
            columnId: 'status',
            options: BILLING_DOCUMENT_STATUS.options,
            ariaLabel: 'Filtrar documentos por status',
            value: search.status ?? 'all',
            onValueChange: (value) =>
              setParam({ status: value === 'all' ? undefined : value }),
          }}
          facets={EXPORT_FACETS}
          enableRowSelection
          initialSorting={[{ id: 'dueDate', desc: false }]}
          facetFilters={facetFilters}
          onFacetFiltersChange={setExportFacet}
          itemNoun={['documento', 'documentos']}
          mobileLabel="Documentos"
          onRowClick={(row) =>
            navigate({
              to: '/dashboard/finance/documents/$id',
              params: { id: row.publicId },
            })
          }
          emptyIcon={Invoice02Icon}
          emptyState="Nenhuma cobrança ainda"
          emptyDescription="Emita a primeira cobrança a partir das ordens de serviço prontas para faturar."
          emptyActions={
            <Button render={<Link to="/dashboard/finance/documents/new" />}>
              <HugeiconsIcon icon={PlusSignIcon} />
              Nova cobrança
            </Button>
          }
          renderMobileRow={(doc) => (
            <StackedRow
              link={(props) => (
                <Link
                  to="/dashboard/finance/documents/$id"
                  params={{ id: doc.publicId }}
                  {...props}
                />
              )}
              icon={Invoice02Icon}
              title={
                <span className="font-mono text-[0.8125rem]">
                  {doc.documentNumber ?? `Rascunho #${doc.id}`}
                </span>
              }
              subtitle={doc.customerName}
              badge={<BillingDocumentStatusBadge status={doc.status} />}
              facts={[
                formatFinanceMoney(doc.totalCents, doc.currency),
                `vence ${formatFinanceDate(doc.dueDate)}`,
              ]}
            />
          )}
          bulkActions={(selected, selection) => {
            const issuableIds = selected
              .filter((doc) => doc.status === 'DRAFT')
              .map((doc) => doc.id)
            const exportableIds = selected
              .filter(
                (doc) =>
                  doc.status !== 'DRAFT' &&
                  doc.status !== 'VOID' &&
                  doc.exportStatus !== 'EXPORTED',
              )
              .map((doc) => doc.id)
            return (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={issuableIds.length === 0}
                  onClick={() =>
                    setBulk({ kind: 'issue', ids: issuableIds, selection })
                  }
                >
                  Emitir ({formatNumber(issuableIds.length)})
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportableIds.length === 0}
                  onClick={() =>
                    setBulk({ kind: 'export', ids: exportableIds, selection })
                  }
                >
                  <HugeiconsIcon icon={SentIcon} />
                  Enviar ao ERP ({formatNumber(exportableIds.length)})
                </Button>
              </>
            )
          }}
        />
      ) : (
        <FinanceDataTable
          key="inst"
          columns={installmentColumns}
          data={installments}
          isLoading={receiptsQuery.isPending}
          getRowId={(row) => String(row.installmentId)}
          searchPlaceholder="Buscar por cliente ou documento…"
          search={search.query ?? ''}
          onSearchChange={(query) => setParam({ query: query || undefined })}
          primaryFilter={{
            columnId: 'installmentStatus',
            options: RECEIVABLE_INSTALLMENT_STATUS.options,
            ariaLabel: 'Filtrar parcelas por situação',
            value: search.parcela ?? 'all',
            onValueChange: (value) =>
              setParam({ parcela: value === 'all' ? undefined : value }),
          }}
          initialSorting={[{ id: 'dueDate', desc: false }]}
          itemNoun={['parcela', 'parcelas']}
          mobileLabel="Parcelas"
          emptyIcon={Invoice02Icon}
          emptyState="Nenhuma parcela ainda"
          emptyDescription="As parcelas aparecem quando um documento de cobrança é emitido."
          renderMobileRow={(row) => (
            <li
              key={row.installmentId}
              className="flex items-start gap-3 px-3.5 py-3"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 font-medium font-mono text-[0.8125rem]">
                    {row.documentNumber ?? `Documento #${row.documentId}`}
                  </span>
                  <StatusBadge
                    tone={installmentToneOf(row.installmentStatus)}
                    className="shrink-0"
                  >
                    {RECEIVABLE_INSTALLMENT_STATUS.parse(row.installmentStatus)
                      ? RECEIVABLE_INSTALLMENT_STATUS.label(
                          row.installmentStatus,
                        )
                      : row.installmentStatus}
                  </StatusBadge>
                </div>
                <span className="truncate text-muted-foreground text-sm">
                  {row.customerName}
                </span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatFinanceMoney(row.amountCents)} · vence{' '}
                  {formatFinanceDate(row.dueDate)}
                </span>
                {row.installmentStatus === 'OPEN' ||
                row.installmentStatus === 'OVERDUE' ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-2 w-fit"
                    onClick={() => openReceipt(row)}
                  >
                    Registrar baixa
                  </Button>
                ) : null}
              </div>
            </li>
          )}
        />
      )}

      <ConfirmActionDialog
        open={bulk !== null}
        onOpenChange={(open) => {
          if (!open) setBulk(null)
        }}
        title={bulk ? BULK_COPY[bulk.kind].title(bulk.ids.length) : ''}
        description={bulk ? BULK_COPY[bulk.kind].description : ''}
        confirmLabel={bulk ? BULK_COPY[bulk.kind].confirm(bulk.ids.length) : ''}
        pending={bulkPending}
        onConfirm={() => void confirmBulk()}
        finalFocus={() => focusListSearch() ?? true}
      />

      <Dialog
        open={receiptRow !== null}
        onOpenChange={(open) => {
          // A running request keeps the dialog: the optimistic row is already
          // flipped, and closing now would hide a failure.
          if (!open && !receiveMutation.isPending) setReceiptRow(null)
        }}
      >
        <DialogPopup>
          <DialogHeader>
            <DialogTitle>Registrar baixa</DialogTitle>
            <DialogDescription>
              Baixa integral da parcela de {shownRow?.customerName ?? 'cliente'}
              . A parcela passa a recebida e o documento é atualizado.
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-3 rounded-lg border bg-muted/40 px-3.5 py-3">
              <div className="flex flex-col">
                <span className="font-medium font-mono text-[0.8125rem]">
                  {shownRow?.documentNumber ??
                    `Documento #${shownRow?.documentId ?? ''}`}
                </span>
                <span className="text-muted-foreground text-xs">
                  vence {formatFinanceDate(shownRow?.dueDate)}
                </span>
              </div>
              <Money
                cents={shownRow?.amountCents ?? 0}
                className="font-semibold text-lg"
              />
            </div>
            <FieldGroup>
              <Field>
                <FieldLabel>Forma de pagamento</FieldLabel>
                <NativeSelect
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(parsePaymentMethod(event.target.value))
                  }
                >
                  {PAYMENT_METHODS.map((method) => (
                    <NativeSelectOption key={method} value={method}>
                      {PAYMENT_METHOD_LABELS[method]}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel>Data do recebimento</FieldLabel>
                <Input
                  type="date"
                  value={receivedAt}
                  onChange={(event) => setReceivedAt(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>Referência</FieldLabel>
                <Input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder="NSU, número da transferência…"
                />
              </Field>
              <Field>
                <FieldLabel>Observações</FieldLabel>
                <Textarea
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </Field>
            </FieldGroup>
          </DialogPanel>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={receiveMutation.isPending}
              onClick={() => setReceiptRow(null)}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={submitReceipt}
              loading={receiveMutation.isPending}
              disabled={!receivedAtPayload(receivedAt)}
            >
              Confirmar baixa
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </PageContainer>
  )
}
