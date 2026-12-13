import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  PlusIcon,
  ReceiptTextIcon,
  SendIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ColumnDef, ColumnFiltersState } from '@tanstack/react-table'
import { plural, t } from '@lingui/core/macro'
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
import { EmptyValue, TwoLineCell } from '@calibra-facil/ui/table-cells'
import { FinanceDateCell } from '@/features/finance/components/finance-cells'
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
import { paymentMethodLabel } from '@/features/finance/payment-methods'
import { useLabCurrency } from '@/hooks/use-lab-currency'

// Display order of the picker; the vocabulary is FINANCIAL_PAYMENT_METHODS.
const PAYMENT_METHODS: readonly FinancialPaymentMethod[] = [
  'BANK_TRANSFER',
  'PIX',
  'BOLETO',
  'CREDIT_CARD',
  'CASH',
  'OTHER',
]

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

type BulkCopy = {
  title: (count: number) => string
  description: string
  confirm: (count: number) => string
  toast: Parameters<typeof toastBulkOutcome>[1]
}

function bulkCopy(kind: BulkKind): BulkCopy {
  if (kind === 'issue') {
    return {
      title: (count) =>
        plural(count, {
          0: 'Emitir 0 documentos?',
          one: 'Emitir # documento?',
          other: 'Emitir # documentos?',
        }),
      description: t`Os rascunhos passam a emitidos, com número e parcelas geradas. Depois de emitidos, vencimento, desconto e itens não podem mais ser editados; só é possível anular.`,
      confirm: (count) =>
        count === 1 ? t`Emitir documento` : t`Emitir documentos`,
      toast: {
        done: (count) =>
          plural(count, {
            0: '0 documentos emitidos',
            one: '# documento emitido',
            other: '# documentos emitidos',
          }),
        failure: (count) =>
          plural(count, {
            0: 'Não foi possível emitir 0 documentos.',
            one: 'Não foi possível emitir # documento.',
            other: 'Não foi possível emitir # documentos.',
          }),
      },
    }
  }
  return {
    title: (count) =>
      plural(count, {
        0: 'Enviar 0 documentos ao ERP?',
        one: 'Enviar # documento ao ERP?',
        other: 'Enviar # documentos ao ERP?',
      }),
    description: t`Os documentos emitidos são enviados à integração financeira e passam a constar como exportados. Um envio com falha continua na fila para nova tentativa.`,
    confirm: (count) =>
      count === 1 ? t`Enviar documento` : t`Enviar documentos`,
    toast: {
      done: (count) =>
        plural(count, {
          0: '0 documentos enviados ao ERP',
          one: '# documento enviado ao ERP',
          other: '# documentos enviados ao ERP',
        }),
      failure: (count) =>
        plural(count, {
          0: 'Não foi possível enviar 0 documentos.',
          one: 'Não foi possível enviar # documento.',
          other: 'Não foi possível enviar # documentos.',
        }),
    },
  }
}

function exportFacets(): FacetConfig[] {
  return [
    {
      columnId: 'exportStatus',
      title: 'ERP',
      options: BILLING_DOCUMENT_EXPORT_STATUS.options,
    },
  ]
}

function dueFact(dueDate: string | null | undefined) {
  const date = formatFinanceDate(dueDate)
  return t`vence ${date}`
}

function draftLabel(id: number) {
  return t`Rascunho #${id}`
}

function documentLabel(documentId: number | string) {
  return t`Documento #${documentId}`
}

function makeDocumentColumns(): ColumnDef<BillingDocumentListItem, unknown>[] {
  return [
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: t`Documento`,
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          primary={
            <Link
              to="/dashboard/finance/documents/$id"
              params={{ id: row.original.publicId }}
              // The row is the tab stop (Enter opens it); the link stays for
              // Cmd/Ctrl-click and a new tab.
              tabIndex={-1}
              className="font-medium font-mono hover:underline"
            >
              {row.original.documentNumber ?? draftLabel(row.original.id)}
            </Link>
          }
          secondary={
            row.original.unitName ? (
              <span className="block max-w-48 truncate">
                {row.original.unitName}
              </span>
            ) : null
          }
        />
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title={t`Cliente`} />,
      meta: { label: t`Cliente`, truncate: 'md' },
    },
    {
      accessorKey: 'status',
      id: 'status',
      header: t`Status`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Status` },
      cell: ({ row }) => (
        <BillingDocumentStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'exportStatus',
      id: 'exportStatus',
      header: 'ERP',
      filterFn: 'arrIncludesSome',
      meta: { label: t`Envio ao ERP` },
      cell: ({ row }) =>
        row.original.status === 'DRAFT' || row.original.status === 'VOID' ? (
          <EmptyValue />
        ) : (
          <ExportStatusBadge status={row.original.exportStatus} />
        ),
    },
    {
      accessorKey: 'dueDate',
      id: 'dueDate',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Vencimento`} />
      ),
      meta: { label: t`Vencimento` },
      cell: ({ row }) => <FinanceDateCell value={row.original.dueDate} />,
    },
    {
      accessorKey: 'totalCents',
      id: 'totalCents',
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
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
}

function makeInstallmentColumns(
  onReceive: (row: ReceiptRow) => void,
): ColumnDef<ReceiptRow, unknown>[] {
  return [
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: t`Documento`,
      enableHiding: false,
      cell: ({ row }) => (
        <span className="font-medium font-mono">
          {row.original.documentNumber ??
            documentLabel(row.original.documentId)}
        </span>
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title={t`Cliente`} />,
      meta: { label: t`Cliente`, truncate: 'md' },
    },
    {
      accessorKey: 'installmentStatus',
      id: 'installmentStatus',
      header: t`Situação`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Situação` },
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
      header: ({ column }) => (
        <SortHeader column={column} title={t`Vencimento`} />
      ),
      meta: { label: t`Vencimento` },
      cell: ({ row }) => <FinanceDateCell value={row.original.dueDate} />,
    },
    {
      accessorKey: 'amountCents',
      id: 'amountCents',
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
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
      header: t`Recebimento`,
      meta: { label: t`Recebimento` },
      cell: ({ row }) =>
        row.original.paidAt ? (
          <span className="text-muted-foreground">
            {formatFinanceDate(row.original.paidAt)}
            {row.original.paymentMethod
              ? ` · ${paymentMethodLabel(row.original.paymentMethod)}`
              : ''}
          </span>
        ) : (
          <EmptyValue />
        ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">{t`Ações`}</span>,
      meta: { align: 'end' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const status = row.original.installmentStatus
        if (status !== 'OPEN' && status !== 'OVERDUE') return null
        return (
          <Button
            variant="outline"
            size="sm"
            onClick={() => onReceive(row.original)}
          >
            {t`Registrar baixa`}
          </Button>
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
  const labCurrency = useLabCurrency()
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

  const shownCustomer = shownRow?.customerName ?? t`cliente`
  const shownDueOn = formatFinanceDate(shownRow?.dueDate)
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

  const documentColumns = useMemo(() => makeDocumentColumns(), [])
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
    const copy = bulkCopy(bulk.kind)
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
  const overdueAmount = formatFinanceMoney(overdueCents, labCurrency)
  const documentCount = documents.length
  const installmentCount = installments.length
  const meta: PageMetaItem[] | undefined = loaded
    ? [
        {
          label: plural(documentCount, {
            0: '0 documentos',
            one: '# documento',
            other: '# documentos',
          }),
        },
        {
          label: plural(installmentCount, {
            0: '0 parcelas',
            one: '# parcela',
            other: '# parcelas',
          }),
        },
        ...(overdueCents > 0
          ? [
              {
                tone: 'critical' as const,
                label: t`${overdueAmount} em atraso`,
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
        title={t`Recebíveis`}
        description={
          meta ? undefined : t`Documentos de cobrança e as parcelas a receber.`
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/finance/documents/new" />}>
            <PlusIcon />
            {t`Nova cobrança`}
          </Button>
        }
        tabs={
          <PageTabs
            value={tab}
            onValueChange={setTab}
            aria-label={t`Visões dos recebíveis`}
            items={[
              {
                value: 'documentos',
                label: t`Documentos`,
                count: documentsQuery.data ? documents.length : undefined,
              },
              {
                value: 'recebimentos',
                label: t`Parcelas`,
                count: receiptsQuery.data ? installments.length : undefined,
              },
            ]}
          />
        }
      />

      {activeError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>
            {tab === 'documentos'
              ? t`Não foi possível carregar os documentos.`
              : t`Não foi possível carregar as parcelas.`}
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
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : tab === 'documentos' ? (
        <FinanceDataTable
          key="docs"
          columns={documentColumns}
          data={documents}
          isLoading={documentsQuery.isPending}
          density="rich"
          getRowId={(row) => String(row.id)}
          searchPlaceholder={t`Buscar por cliente ou número…`}
          search={search.query ?? ''}
          onSearchChange={(query) => setParam({ query: query || undefined })}
          primaryFilter={{
            columnId: 'status',
            options: BILLING_DOCUMENT_STATUS.options,
            ariaLabel: t`Filtrar documentos por status`,
            value: search.status ?? 'all',
            onValueChange: (value) =>
              setParam({ status: value === 'all' ? undefined : value }),
          }}
          facets={exportFacets()}
          enableRowSelection
          initialSorting={[{ id: 'dueDate', desc: false }]}
          facetFilters={facetFilters}
          onFacetFiltersChange={setExportFacet}
          itemNoun={[t`documento`, t`documentos`]}
          mobileLabel={t`Documentos`}
          onRowClick={(row) =>
            navigate({
              to: '/dashboard/finance/documents/$id',
              params: { id: row.publicId },
            })
          }
          emptyIcon={ReceiptTextIcon}
          emptyState={t`Nenhuma cobrança ainda`}
          emptyDescription={t`Emita a primeira cobrança a partir das ordens de serviço prontas para faturar.`}
          emptyActions={
            <Button render={<Link to="/dashboard/finance/documents/new" />}>
              <PlusIcon />
              {t`Nova cobrança`}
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
              icon={ReceiptTextIcon}
              title={
                <span className="font-mono text-[0.8125rem]">
                  {doc.documentNumber ?? draftLabel(doc.id)}
                </span>
              }
              subtitle={doc.customerName}
              badge={<BillingDocumentStatusBadge status={doc.status} />}
              facts={[
                formatFinanceMoney(doc.totalCents, doc.currency),
                dueFact(doc.dueDate),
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
            const issueCount = formatNumber(issuableIds.length)
            const exportCount = formatNumber(exportableIds.length)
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
                  {t`Emitir (${issueCount})`}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={exportableIds.length === 0}
                  onClick={() =>
                    setBulk({ kind: 'export', ids: exportableIds, selection })
                  }
                >
                  <SendIcon />
                  {t`Enviar ao ERP (${exportCount})`}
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
          searchPlaceholder={t`Buscar por cliente ou documento…`}
          search={search.query ?? ''}
          onSearchChange={(query) => setParam({ query: query || undefined })}
          primaryFilter={{
            columnId: 'installmentStatus',
            options: RECEIVABLE_INSTALLMENT_STATUS.options,
            ariaLabel: t`Filtrar parcelas por situação`,
            value: search.parcela ?? 'all',
            onValueChange: (value) =>
              setParam({ parcela: value === 'all' ? undefined : value }),
          }}
          initialSorting={[{ id: 'dueDate', desc: false }]}
          itemNoun={[t`parcela`, t`parcelas`]}
          mobileLabel={t`Parcelas`}
          emptyIcon={ReceiptTextIcon}
          emptyState={t`Nenhuma parcela ainda`}
          emptyDescription={t`As parcelas aparecem quando um documento de cobrança é emitido.`}
          renderMobileRow={(row) => {
            const dueOn = formatFinanceDate(row.dueDate)
            return (
              <li
                key={row.installmentId}
                className="flex items-start gap-3 px-3.5 py-3"
              >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-medium font-mono text-[0.8125rem]">
                      {row.documentNumber ?? documentLabel(row.documentId)}
                    </span>
                    <StatusBadge
                      tone={installmentToneOf(row.installmentStatus)}
                      className="shrink-0"
                    >
                      {RECEIVABLE_INSTALLMENT_STATUS.parse(
                        row.installmentStatus,
                      )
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
                    {formatFinanceMoney(row.amountCents, row.currency)} ·{' '}
                    {t`vence ${dueOn}`}
                  </span>
                  {row.installmentStatus === 'OPEN' ||
                  row.installmentStatus === 'OVERDUE' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-2 w-fit"
                      onClick={() => openReceipt(row)}
                    >
                      {t`Registrar baixa`}
                    </Button>
                  ) : null}
                </div>
              </li>
            )
          }}
        />
      )}

      <ConfirmActionDialog
        open={bulk !== null}
        onOpenChange={(open) => {
          if (!open) setBulk(null)
        }}
        title={bulk ? bulkCopy(bulk.kind).title(bulk.ids.length) : ''}
        description={bulk ? bulkCopy(bulk.kind).description : ''}
        confirmLabel={bulk ? bulkCopy(bulk.kind).confirm(bulk.ids.length) : ''}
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
            <DialogTitle>{t`Registrar baixa`}</DialogTitle>
            <DialogDescription>
              {t`Baixa integral da parcela de ${shownCustomer}. A parcela passa a recebida e o documento é atualizado.`}
            </DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-3 rounded-lg border bg-muted/40 px-3.5 py-3">
              <div className="flex flex-col">
                <span className="font-medium font-mono text-[0.8125rem]">
                  {shownRow?.documentNumber ??
                    documentLabel(shownRow?.documentId ?? '')}
                </span>
                <span className="text-muted-foreground text-xs">
                  {t`vence ${shownDueOn}`}
                </span>
              </div>
              <Money
                cents={shownRow?.amountCents ?? 0}
                className="font-semibold text-lg"
              />
            </div>
            <FieldGroup>
              <Field>
                <FieldLabel>{t`Forma de pagamento`}</FieldLabel>
                <NativeSelect
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(parsePaymentMethod(event.target.value))
                  }
                >
                  {PAYMENT_METHODS.map((method) => (
                    <NativeSelectOption key={method} value={method}>
                      {paymentMethodLabel(method)}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
              <Field>
                <FieldLabel>{t`Data do recebimento`}</FieldLabel>
                <Input
                  type="date"
                  value={receivedAt}
                  onChange={(event) => setReceivedAt(event.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel>{t`Referência`}</FieldLabel>
                <Input
                  value={reference}
                  onChange={(event) => setReference(event.target.value)}
                  placeholder={t`NSU, número da transferência…`}
                />
              </Field>
              <Field>
                <FieldLabel>{t`Observações`}</FieldLabel>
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
              {t`Cancelar`}
            </Button>
            <Button
              type="button"
              onClick={submitReceipt}
              loading={receiveMutation.isPending}
              disabled={!receivedAtPayload(receivedAt)}
            >
              {t`Confirmar baixa`}
            </Button>
          </DialogFooter>
        </DialogPopup>
      </Dialog>
    </PageContainer>
  )
}
