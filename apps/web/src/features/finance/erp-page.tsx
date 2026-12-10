import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Alert02Icon,
  ArrowRight01Icon,
  CloudIcon,
  RefreshIcon,
  SentIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ColumnDef } from '@tanstack/react-table'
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
  return row.documentNumber ?? `Documento #${row.id}`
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
  if (!row.documentNumber) return <div className={className}>{children}</div>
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
  if (row.exportStatus === 'FAILED') return 'falha no último envio'
  if (row.exportedAt) return `enviado em ${formatFinanceDate(row.exportedAt)}`
  return 'ainda não enviado'
}

function exportActionLabel(row: ErpRow) {
  if (row.exportStatus === 'EXPORTED') return 'Reenviar'
  if (row.exportStatus === 'FAILED') return 'Tentar de novo'
  return 'Enviar'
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
      header: 'Documento',
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <ErpDocumentLink
            row={row.original}
            className="w-fit whitespace-nowrap font-medium font-mono text-[0.8125rem] hover:underline"
          >
            {documentLabel(row.original)}
          </ErpDocumentLink>
          <span className="text-muted-foreground text-xs">
            emissão {formatFinanceDate(row.original.issueDate)}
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
      meta: { label: 'Status' },
      cell: ({ row }) => (
        <BillingDocumentStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'exportStatus',
      id: 'exportStatus',
      header: 'Envio ao ERP',
      filterFn: 'arrIncludesSome',
      meta: { label: 'Envio ao ERP' },
      cell: ({ row }) => (
        <div className="flex flex-col items-start gap-0.5">
          <ExportStatusBadge status={row.original.exportStatus} />
          <span className="text-muted-foreground text-xs">
            {exportNote(row.original)}
          </span>
        </div>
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
        />
      ),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">Ações</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="text-end">
          <Button
            variant={
              row.original.exportStatus === 'EXPORTED' ? 'ghost' : 'outline'
            }
            size="sm"
            onClick={() => onExport(row.original)}
          >
            {exportActionLabel(row.original)}
          </Button>
        </div>
      ),
    },
  ]
}

export function FinanceErpPage({ exportFilter }: { exportFilter?: string }) {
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
        done: ['documento enviado ao ERP', 'documentos enviados ao ERP'],
        noun: ['documento', 'documentos'],
        failure: 'Não foi possível enviar',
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
  const count = request?.ids.length ?? 0
  const verb = request?.resend ? 'Reenviar' : 'Enviar'
  const subject =
    request?.label ??
    `${formatNumber(count)} ${count === 1 ? 'documento' : 'documentos'}`

  return (
    <PageContainer>
      <PageHeader
        title="ERP financeiro"
        description="Documentos emitidos e o envio de cada um à integração financeira."
        primaryAction={
          // One filled button: the larger of the two queues the tiles count.
          waitingIds.length > 0 ? (
            <Button
              onClick={() => setRequest({ ids: waitingIds, resend: false })}
              disabled={pending}
            >
              <HugeiconsIcon icon={CloudIcon} />
              Enviar pendentes ({formatNumber(waitingIds.length)})
            </Button>
          ) : failedIds.length > 0 ? (
            <Button
              onClick={() => setRequest({ ids: failedIds, resend: false })}
              disabled={pending}
            >
              <HugeiconsIcon icon={RefreshIcon} />
              Tentar de novo ({formatNumber(failedIds.length)})
            </Button>
          ) : undefined
        }
        actions={
          waitingIds.length > 0 && failedIds.length > 0
            ? [
                {
                  label: `Tentar de novo (${formatNumber(failedIds.length)})`,
                  icon: RefreshIcon,
                  onClick: () => setRequest({ ids: failedIds, resend: false }),
                },
              ]
            : []
        }
      />

      {exportsQuery.isError ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar a fila de envio.</AlertTitle>
          <AlertDescription>
            {exportsQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={exportsQuery.isFetching}
              onClick={() => void exportsQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {exportsQuery.data ? (
            <StatStrip columns={3} aria-label="Resumo dos envios ao ERP">
              <SignalTile
                label="A enviar"
                tone={waiting.length > 0 ? 'info' : 'neutral'}
                value={formatFinanceMoney(waitingCents)}
                hint={`${formatNumber(waiting.length)} ${waiting.length === 1 ? 'documento' : 'documentos'}`}
                render={
                  <Link
                    to="/dashboard/finance/erp"
                    search={{ export: 'NOT_EXPORTED' }}
                  />
                }
              />
              <SignalTile
                label="Enviados"
                tone={exported.length > 0 ? 'ok' : 'neutral'}
                value={formatNumber(exported.length)}
                hint={
                  exported.length === 1
                    ? 'documento no ERP'
                    : 'documentos no ERP'
                }
                render={
                  <Link
                    to="/dashboard/finance/erp"
                    search={{ export: 'EXPORTED' }}
                  />
                }
              />
              <SignalTile
                label="Com falha"
                tone={failed.length > 0 ? 'critical' : 'neutral'}
                value={formatNumber(failed.length)}
                hint={
                  failed.length > 0
                    ? 'precisam de novo envio'
                    : 'nenhuma falha no último envio'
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
              Os números e a lista consideram os {ERP_LIST_LIMIT} documentos
              emitidos mais recentes.
            </p>
          ) : null}

          <FinanceDataTable
            columns={columns}
            data={rows}
            isLoading={exportsQuery.isPending}
            getRowId={(row) => String(row.id)}
            searchPlaceholder="Buscar por cliente ou número…"
            search={query}
            onSearchChange={setQuery}
            primaryFilter={{
              columnId: 'exportStatus',
              options: BILLING_DOCUMENT_EXPORT_STATUS.options,
              ariaLabel: 'Filtrar por envio ao ERP',
              value: activeFilter,
              onValueChange: setFilter,
            }}
            enableRowSelection
            itemNoun={['documento', 'documentos']}
            mobileLabel="Documentos"
            emptyIcon={SentIcon}
            emptyState="Nada na fila de envio"
            emptyDescription="Os documentos emitidos aparecem aqui para serem enviados à integração financeira."
            renderMobileRow={(row) => (
              <li data-slot="stacked-row" className="flex flex-col">
                <ErpDocumentLink
                  row={row}
                  className="flex min-w-0 items-start gap-3 px-3.5 pt-3 pb-1.5 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <HugeiconsIcon
                      icon={SentIcon}
                      aria-hidden
                      className="size-4.5"
                    />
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
                    <HugeiconsIcon
                      icon={ArrowRight01Icon}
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
                    aria-label={`${exportActionLabel(row)} ${documentLabel(row)}`}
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
              return (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={ids.length === 0}
                  onClick={() => setRequest({ ids, resend: false, selection })}
                >
                  <HugeiconsIcon icon={SentIcon} />
                  Enviar ({formatNumber(ids.length)})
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
        title={`${verb} ${subject} ao ERP?`}
        description={
          request?.resend
            ? 'O documento já consta como enviado. Reenviar o envia de novo à integração financeira.'
            : 'Cada documento é enviado à integração financeira e passa a constar como enviado. Um envio com falha continua na fila para nova tentativa.'
        }
        confirmLabel={`${verb} ${count === 1 ? 'documento' : 'documentos'}`}
        pending={pending}
        onConfirm={() => void confirmExport()}
        finalFocus={() => focusListSearch() ?? true}
      />
    </PageContainer>
  )
}
