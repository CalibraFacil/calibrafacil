import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  CloudIcon,
  RefreshCwIcon,
  SendIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { plural, t } from '@lingui/core/macro'
import { BILLING_DOCUMENT_EXPORT_STATUS } from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'

import {
  BillingDocumentStatusBadge,
  ExportStatusBadge,
} from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import {
  FinanceDataTable,
  SortHeader,
  type BulkSelection,
} from '@/features/finance/components/finance-data-table'
import { toastBulkOutcome } from '@/features/finance/bulk-outcome'
import { useFinanceErpData } from '@/features/finance/queries'
import { useBulkExportErpDocumentsMutation } from '@/features/finance/mutations'
import type { ErpExportsResponse } from '@/features/finance/types'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'
import { cn } from '@calibra-facil/ui/utils'
import { useLabCurrency } from '@/hooks/use-lab-currency'

type ErpRow = ErpExportsResponse['data'][number]

/** The API lists the 50 most recently updated issued documents. */
const ERP_LIST_LIMIT = 50

type ExportRequest = {
  ids: number[]
  /** The document the request names, when it is one row. */
  label?: string
  /** Every document was already sent: the dialog says "Reenviar". */
  resend: boolean
  /** Set for a request over the table selection: the refused stay selected. */
  selection?: BulkSelection
}

function documentLabel(row: ErpRow) {
  const id = row.id
  return row.documentNumber ?? t`Documento #${id}`
}

/** One tap on a row opens the document (in Recebíveis); sending is its own button. */
function ErpDocumentLink({
  row,
  className,
  children,
}: {
  row: ErpRow
  className?: string
  children: ReactNode
}) {
  // Recebíveis finds the document by its number: without one the link would
  // open the whole list, so the row names the document and goes nowhere.
  if (!row.documentNumber) return <span className={className}>{children}</span>
  return (
    <Link
      to="/dashboard/finance/receivables"
      search={{ query: row.documentNumber }}
      className={className}
    >
      {children}
    </Link>
  )
}

function exportNote(row: ErpRow) {
  if (row.exportStatus === 'FAILED') return t`falha no último envio`
  if (row.exportedAt) {
    const exportedOn = formatFinanceDate(row.exportedAt)
    return t`enviado em ${exportedOn}`
  }
  return t`ainda não enviado`
}

function issueNote(row: ErpRow) {
  const issuedOn = formatFinanceDate(row.issueDate)
  return t`emissão ${issuedOn}`
}

function exportAriaLabel(row: ErpRow) {
  const action = exportActionLabel(row)
  const document = documentLabel(row)
  return t`${action} ${document}`
}

/** The confirmation's question: one named document, or how many. */
function exportTitle(request: ExportRequest | null) {
  const count = request?.ids.length ?? 0
  const label = request?.label
  if (request?.resend) {
    return label
      ? t`Reenviar ${label} ao ERP?`
      : plural(count, {
          0: 'Reenviar 0 documentos ao ERP?',
          one: 'Reenviar # documento ao ERP?',
          other: 'Reenviar # documentos ao ERP?',
        })
  }
  return label
    ? t`Enviar ${label} ao ERP?`
    : plural(count, {
        0: 'Enviar 0 documentos ao ERP?',
        one: 'Enviar # documento ao ERP?',
        other: 'Enviar # documentos ao ERP?',
      })
}

function exportConfirmLabel(request: ExportRequest | null) {
  const single = (request?.ids.length ?? 0) === 1
  if (request?.resend) {
    return single ? t`Reenviar documento` : t`Reenviar documentos`
  }
  return single ? t`Enviar documento` : t`Enviar documentos`
}

function exportActionLabel(row: ErpRow) {
  if (row.exportStatus === 'EXPORTED') return t`Reenviar`
  if (row.exportStatus === 'FAILED') return t`Tentar de novo`
  return t`Enviar`
}

function makeErpColumns({
  onExport,
}: {
  onExport: (row: ErpRow) => void
}): ColumnDef<ErpRow, unknown>[] {
  return [
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: t`Documento`,
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          primary={
            <ErpDocumentLink
              row={row.original}
              className="font-medium font-mono hover:underline"
            >
              {documentLabel(row.original)}
            </ErpDocumentLink>
          }
          secondary={issueNote(row.original)}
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
      meta: { label: t`Status` },
      cell: ({ row }) => (
        <BillingDocumentStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'exportStatus',
      id: 'exportStatus',
      header: t`Envio ao ERP`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Envio ao ERP` },
      cell: ({ row }) => (
        <TwoLineCell
          truncate="sm"
          primary={<ExportStatusBadge status={row.original.exportStatus} />}
          secondary={exportNote(row.original)}
        />
      ),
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
        />
      ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">{t`Ações`}</span>,
      meta: { align: 'end' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <Button
          variant={
            row.original.exportStatus === 'EXPORTED' ? 'ghost' : 'outline'
          }
          size="sm"
          onClick={() => onExport(row.original)}
        >
          {exportActionLabel(row.original)}
        </Button>
      ),
    },
  ]
}

export function FinanceErpPage({ exportFilter }: { exportFilter?: string }) {
  const labCurrency = useLabCurrency()
  const navigate = useNavigate()
  const exportsQuery = useFinanceErpData()
  const bulkExport = useBulkExportErpDocumentsMutation()
  const [request, setRequest] = useState<ExportRequest | null>(null)
  const [query, setQuery] = useState('')
  const pending = bulkExport.isPending

  const rows = exportsQuery.data?.data ?? []
  const waiting = rows.filter((row) => row.exportStatus === 'NOT_EXPORTED')
  const exported = rows.filter((row) => row.exportStatus === 'EXPORTED')
  const failed = rows.filter((row) => row.exportStatus === 'FAILED')
  const waitingCents = waiting.reduce((sum, row) => sum + row.totalCents, 0)
  const waitingIds = waiting.map((row) => row.id)
  const failedIds = failed.map((row) => row.id)

  const activeFilter = BILLING_DOCUMENT_EXPORT_STATUS.parse(exportFilter ?? '')
    ? (exportFilter ?? 'all')
    : 'all'

  function setFilter(value: string) {
    void navigate({
      to: '/dashboard/finance/erp',
      search: { export: value === 'all' ? undefined : value },
      replace: true,
    })
  }

  async function confirmExport() {
    if (!request) return
    const outcome = await bulkExport.mutateAsync(request.ids)
    toastBulkOutcome(
      outcome,
      {
        done: (done) =>
          plural(done, {
            0: '0 documentos enviados ao ERP',
            one: '# documento enviado ao ERP',
            other: '# documentos enviados ao ERP',
          }),
        failure: (refused) =>
          plural(refused, {
            0: 'Não foi possível enviar 0 documentos.',
            one: 'Não foi possível enviar # documento.',
            other: 'Não foi possível enviar # documentos.',
          }),
      },
      request.selection ? 'selected' : 'queue',
    )
    // A total failure keeps the dialog for a retry. A partial one closes it and
    // leaves only the refused documents selected (or in the queue).
    if (outcome.ok > 0) {
      request.selection?.keepOnly(outcome.failedIds.map(String))
      setRequest(null)
    }
  }

  const requestRow = useCallback(
    (row: ErpRow) =>
      setRequest({
        ids: [row.id],
        label: documentLabel(row),
        resend: row.exportStatus === 'EXPORTED',
      }),
    [],
  )
  const columns = useMemo(
    () => makeErpColumns({ onExport: requestRow }),
    [requestRow],
  )
  const waitingCount = formatNumber(waitingIds.length)
  const waitingDocs = waiting.length
  const failedCount = formatNumber(failedIds.length)
  const listLimit = ERP_LIST_LIMIT

  return (
    <PageContainer>
      <PageHeader
        title={t`ERP financeiro`}
        description={t`Documentos emitidos e o envio de cada um à integração financeira.`}
        primaryAction={
          // One filled button: the larger of the two queues the tiles count.
          waitingIds.length > 0 ? (
            <Button
              onClick={() => setRequest({ ids: waitingIds, resend: false })}
              disabled={pending}
            >
              <CloudIcon />
              {t`Enviar pendentes (${waitingCount})`}
            </Button>
          ) : failedIds.length > 0 ? (
            <Button
              onClick={() => setRequest({ ids: failedIds, resend: false })}
              disabled={pending}
            >
              <RefreshCwIcon />
              {t`Tentar de novo (${failedCount})`}
            </Button>
          ) : undefined
        }
        actions={
          waitingIds.length > 0 && failedIds.length > 0
            ? [
                {
                  label: t`Tentar de novo (${failedCount})`,
                  icon: RefreshCwIcon,
                  onClick: () => setRequest({ ids: failedIds, resend: false }),
                },
              ]
            : []
        }
      />

      {exportsQuery.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar a fila de envio.`}</AlertTitle>
          <AlertDescription>
            {exportsQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={exportsQuery.isFetching}
              onClick={() => void exportsQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {exportsQuery.data ? (
            <StatStrip columns={3} aria-label={t`Resumo dos envios ao ERP`}>
              <SignalTile
                label={t`A enviar`}
                tone={waiting.length > 0 ? 'info' : 'neutral'}
                value={formatFinanceMoney(waitingCents, labCurrency)}
                hint={plural(waitingDocs, {
                  0: '0 documentos',
                  one: '# documento',
                  other: '# documentos',
                })}
                render={
                  <Link
                    to="/dashboard/finance/erp"
                    search={{ export: 'NOT_EXPORTED' }}
                  />
                }
              />
              <SignalTile
                label={t`Enviados`}
                tone={exported.length > 0 ? 'ok' : 'neutral'}
                value={formatNumber(exported.length)}
                hint={
                  exported.length === 1
                    ? t`documento no ERP`
                    : t`documentos no ERP`
                }
                render={
                  <Link
                    to="/dashboard/finance/erp"
                    search={{ export: 'EXPORTED' }}
                  />
                }
              />
              <SignalTile
                label={t`Com falha`}
                tone={failed.length > 0 ? 'critical' : 'neutral'}
                value={formatNumber(failed.length)}
                hint={
                  failed.length > 0
                    ? t`precisam de novo envio`
                    : t`nenhuma falha no último envio`
                }
                render={
                  <Link
                    to="/dashboard/finance/erp"
                    search={{ export: 'FAILED' }}
                  />
                }
              />
            </StatStrip>
          ) : null}

          {rows.length >= ERP_LIST_LIMIT ? (
            <p className="-mt-3 text-muted-foreground text-xs">
              {t`Os números e a lista consideram os ${listLimit} documentos emitidos mais recentes.`}
            </p>
          ) : null}

          <FinanceDataTable
            columns={columns}
            data={rows}
            isLoading={exportsQuery.isPending}
            density="rich"
            getRowId={(row) => String(row.id)}
            searchPlaceholder={t`Buscar por cliente ou número…`}
            search={query}
            onSearchChange={setQuery}
            primaryFilter={{
              columnId: 'exportStatus',
              options: BILLING_DOCUMENT_EXPORT_STATUS.options,
              ariaLabel: t`Filtrar por envio ao ERP`,
              value: activeFilter,
              onValueChange: setFilter,
            }}
            enableRowSelection
            itemNoun={[t`documento`, t`documentos`]}
            mobileLabel={t`Documentos`}
            emptyIcon={SendIcon}
            emptyState={t`Nada na fila de envio`}
            emptyDescription={t`Os documentos emitidos aparecem aqui para serem enviados à integração financeira.`}
            renderMobileRow={(row) => (
              <li data-slot="stacked-row" className="flex flex-col">
                <ErpDocumentLink
                  row={row}
                  className="flex min-w-0 items-start gap-3 px-3.5 pt-3 pb-1.5 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <SendIcon aria-hidden className="size-4.5" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-start justify-between gap-2">
                      <span className="min-w-0 whitespace-nowrap font-medium font-mono text-[0.8125rem]">
                        {documentLabel(row)}
                      </span>
                      <ExportStatusBadge status={row.exportStatus} />
                    </span>
                    <span className="truncate text-muted-foreground text-sm">
                      {row.customerName}
                    </span>
                    <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground text-xs tabular-nums">
                      <span>
                        {formatFinanceMoney(row.totalCents, row.currency)}
                      </span>
                      <span>{exportNote(row)}</span>
                    </span>
                  </span>
                  {row.documentNumber ? (
                    <ChevronRightIcon
                      aria-hidden
                      className={cn(
                        'mt-2 size-4 shrink-0 text-muted-foreground/60',
                      )}
                    />
                  ) : null}
                </ErpDocumentLink>
                <div className="flex justify-end px-3.5 pb-3">
                  <Button
                    variant={
                      row.exportStatus === 'EXPORTED' ? 'ghost' : 'outline'
                    }
                    size="sm"
                    aria-label={exportAriaLabel(row)}
                    onClick={() => requestRow(row)}
                  >
                    {exportActionLabel(row)}
                  </Button>
                </div>
              </li>
            )}
            bulkActions={(selected, selection) => {
              const ids = selected
                .filter((row) => row.exportStatus !== 'EXPORTED')
                .map((row) => row.id)
              const sendCount = formatNumber(ids.length)
              return (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ids.length === 0}
                  onClick={() => setRequest({ ids, resend: false, selection })}
                >
                  <SendIcon />
                  {t`Enviar (${sendCount})`}
                </Button>
              )
            }}
          />
        </>
      )}

      <ConfirmActionDialog
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) setRequest(null)
        }}
        title={exportTitle(request)}
        description={
          request?.resend
            ? t`O documento já consta como enviado. Reenviar o envia de novo à integração financeira.`
            : t`Cada documento é enviado à integração financeira e passa a constar como enviado. Um envio com falha continua na fila para nova tentativa.`
        }
        confirmLabel={exportConfirmLabel(request)}
        pending={pending}
        onConfirm={() => void confirmExport()}
        finalFocus={() => focusListSearch() ?? true}
      />
    </PageContainer>
  )
}
