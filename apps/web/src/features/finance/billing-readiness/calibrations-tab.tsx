import { useCallback, useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import {
  CircleCheckIcon,
  InfoIcon,
  LockIcon,
  ReceiptTextIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ColumnDef, Row, RowSelectionState } from '@tanstack/react-table'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import type { FinanceEligibleJob } from '@calibra-facil/contracts'
import { formatNumber } from '@calibra-facil/shared/format'

import { formatFinanceDate } from '@/lib/finance-formatters'
import { jobRouteId } from '@/lib/route-identifiers'
import { calibraApi } from '@/utils/api'
import { Money } from '@/features/finance/finance-display'
import { BillingDocumentStatusBadge } from '@/features/finance/components/finance-status-badges'
import { FinanceDateCell } from '@/features/finance/components/finance-cells'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { financeKeys } from '@/features/finance/keys'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'

import {
  mixedSelectionReason,
  buildCreateDocumentBody,
  canSelectJob,
  constrainSelection,
  selectionAnchor,
  totalsByCurrency,
} from './model'

type CreatedDocument = Awaited<
  ReturnType<typeof calibraApi.finance.createDocument>
>['data']

/** What the last confirmed request created, as the server returned it. */
type Created = {
  document: CreatedDocument
  customerName: string
  jobCount: number
}

function MoneyList({
  totals,
}: {
  totals: ReadonlyArray<{ currency: string; cents: number }>
}) {
  return (
    <>
      {totals.map((total, index) => (
        <span key={total.currency}>
          {index > 0 ? ' + ' : null}
          <Money cents={total.cents} currency={total.currency} />
        </span>
      ))}
    </>
  )
}

function jobCodes(jobs: ReadonlyArray<FinanceEligibleJob>): string {
  const shown = jobs.slice(0, 4).map((job) => job.jobId)
  const rest = jobs.length - shown.length
  const codes = shown.join(', ')
  const more = formatNumber(rest)
  return rest > 0 ? t`${codes} e mais ${more}` : codes
}

function termLabel(days: number) {
  return plural(days, { 0: '0 dias', one: '# dia', other: '# dias' })
}

function JobIdentity({ job }: { job: FinanceEligibleJob }) {
  return (
    <TwoLineCell
      truncate="md"
      primary={<span className="font-medium">{job.customerName}</span>}
      secondary={
        <>
          <Link
            to="/dashboard/jobs/$id"
            params={{ id: jobRouteId(job) }}
            className="font-mono text-link underline-offset-2 hover:underline"
          >
            {job.jobId}
          </Link>{' '}
          · {job.serviceName}
        </>
      }
    />
  )
}

function makeJobColumns({
  onBill,
}: {
  onBill: (job: FinanceEligibleJob) => void
}): ColumnDef<FinanceEligibleJob, unknown>[] {
  return [
    {
      id: 'customer',
      accessorFn: (row) =>
        `${row.customerName} ${row.jobId} ${row.serviceName} ${row.unitName}`,
      header: ({ column }) => (
        <SortHeader column={column} title={t`Calibração`} />
      ),
      enableHiding: false,
      cell: ({ row }) => <JobIdentity job={row.original} />,
    },
    {
      id: 'unit',
      accessorFn: (row) => row.unitName,
      header: t({ message: 'Unidade', context: 'organization unit' }),
      meta: {
        label: t({ message: 'Unidade', context: 'organization unit' }),
        truncate: 'sm',
      },
      cell: ({ row }) => row.original.unitName,
    },
    {
      id: 'approvedAt',
      accessorFn: (row) => row.approvedAt ?? '',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Aprovada`} />
      ),
      meta: { label: t`Aprovada` },
      cell: ({ row }) => <FinanceDateCell value={row.original.approvedAt} />,
    },
    {
      id: 'terms',
      accessorFn: (row) => row.paymentTermDays,
      header: ({ column }) => (
        <SortHeader
          column={column}
          title={t({ message: 'Prazo', context: 'payment term' })}
        />
      ),
      meta: {
        label: t({ message: 'Prazo', context: 'payment term' }),
        numeric: true,
      },
      cell: ({ row }) => termLabel(row.original.paymentTermDays),
    },
    {
      id: 'price',
      accessorFn: (row) => row.priceCents,
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.priceCents}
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
      cell: ({ row }) => {
        const jobId = row.original.jobId
        return (
          <Button
            variant="outline"
            size="sm"
            aria-label={t`Faturar ${jobId}`}
            onClick={() => onBill(row.original)}
          >
            {t`Faturar`}
          </Button>
        )
      },
    },
  ]
}

/** The tab for someone without `financial:document_create`: why it is closed. */
export function CalibrationsTabLocked() {
  return (
    <TableState>
      <EmptyState
        size="sm"
        icon={LockIcon}
        title={t`Sem permissão para faturar calibrações`}
        description={t`Listar e faturar calibrações avulsas exige a permissão de criar documentos de cobrança, que administradores e proprietários têm.`}
      />
    </TableState>
  )
}

/**
 * "Calibrações avulsas": approved calibrations of no service order and with
 * no billing document yet, as the API lists them. A calibration opened from an
 * order or linked to it is charged on the order's own document (spec §3.6), so
 * the API leaves it out here and refuses to bill it alone.
 * "Faturar" creates one document for a row; a selection of one customer's
 * rows creates one consolidated document. Nothing is shown as done until the
 * server answers with the document it created.
 */
export function CalibrationsTab({
  jobs,
  isLoading,
  error,
  isRefetching,
  onRetry,
}: {
  jobs: FinanceEligibleJob[]
  isLoading: boolean
  error: Error | null
  isRefetching: boolean
  onRetry: () => void
}) {
  const queryClient = useQueryClient()
  const [selection, setSelection] = useState<RowSelectionState>({})
  const [refused, setRefused] = useState(false)
  const [request, setRequest] = useState<FinanceEligibleJob[] | null>(null)
  const [created, setCreated] = useState<Created | null>(null)

  const anchor = selectionAnchor(jobs, selection)

  const createMutation = useMutation({
    mutationFn: (toBill: ReadonlyArray<FinanceEligibleJob>) =>
      calibraApi.finance.createDocument({
        body: buildCreateDocumentBody(toBill),
      }),
    onSuccess: (result, toBill) => {
      setCreated({
        document: result.data,
        customerName: toBill[0]?.customerName ?? '',
        jobCount: toBill.length,
      })
      setSelection({})
      setRefused(false)
      setRequest(null)
      // The billed jobs leave the list only once the server lists them again.
      void queryClient.invalidateQueries({ queryKey: financeKeys.documents })
      void queryClient.invalidateQueries({
        queryKey: financeKeys.billingReadiness,
      })
      void queryClient.invalidateQueries({ queryKey: financeKeys.overview })
    },
    // A refusal (a row linked to an order or billed since the list loaded)
    // stays in the dialog; the list is read again so the row leaves.
    onError: () => {
      void queryClient.invalidateQueries({ queryKey: financeKeys.documents })
    },
  })

  function changeSelection(next: RowSelectionState) {
    const result = constrainSelection(jobs, selection, next)
    setSelection(result.selection)
    setRefused(result.refused)
  }

  // A dialog opens without the last request's failure.
  const resetCreate = createMutation.reset
  const openRequest = useCallback(
    (toBill: FinanceEligibleJob[]) => {
      resetCreate()
      setRequest(toBill)
    },
    [resetCreate],
  )

  // Stable while the selection's group is: a new function each render would
  // rebuild the table's column model.
  const canSelectRow = useCallback(
    (row: Row<FinanceEligibleJob>) => canSelectJob(row.original, anchor),
    [anchor],
  )

  const columns = useMemo(
    () => makeJobColumns({ onBill: (job) => openRequest([job]) }),
    [openRequest],
  )

  if (error) {
    return (
      <Alert variant="error">
        <TriangleAlertIcon />
        <AlertTitle>
          {t`Não foi possível carregar as calibrações a faturar.`}
        </AlertTitle>
        <AlertDescription>
          {error.message}
          <Button
            variant="outline"
            size="sm"
            className="w-fit"
            loading={isRefetching}
            onClick={onRetry}
          >
            {t`Tentar novamente`}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }

  const requestTotals = totalsByCurrency(
    (request ?? []).map((job) => ({
      currency: job.currency,
      cents: job.priceCents,
    })),
  )
  const [firstRequested] = request ?? []
  const consolidated = (request?.length ?? 0) > 1
  const requestedCustomer = firstRequested?.customerName ?? ''
  const customerLabel = firstRequested?.customerName ?? t`o cliente`
  const jobLabel = firstRequested?.jobId ?? t`a calibração`
  const requestedUnit = firstRequested?.unitName ?? ''
  const requestedCount = formatNumber(request?.length ?? 0)
  const requestedCodes = request ? jobCodes(request) : ''
  const createdCustomer = created?.customerName ?? ''
  const createdNumber = created?.document.documentNumber ?? t`Sem número`
  const createdJobs = created?.jobCount ?? 0
  const createdCount = created
    ? plural(createdJobs, {
        0: '0 calibrações',
        one: '# calibração',
        other: '# calibrações',
      })
    : ''
  const createdDueDate = created
    ? formatFinanceDate(created.document.dueDate)
    : ''
  const createdDue = created ? t`vence ${createdDueDate}` : ''

  return (
    <>
      {created ? (
        <Alert variant="success" role="status">
          <CircleCheckIcon />
          <AlertTitle>
            {t`Documento de cobrança criado para ${createdCustomer}`}
          </AlertTitle>
          <AlertDescription>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="font-mono">{createdNumber}</span>
              <BillingDocumentStatusBadge status={created.document.status} />
              <span>
                {createdCount} ·{' '}
                <Money
                  cents={created.document.totalCents}
                  currency={created.document.currency}
                />{' '}
                · {createdDue}
              </span>
            </span>
            <span className="flex flex-wrap gap-2">
              <Link
                to="/dashboard/finance/documents/$id"
                params={{ id: created.document.publicId }}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
              >
                {t`Abrir documento`}
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setCreated(null)}
              >
                {t`Fechar aviso`}
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {refused ? (
        <p
          role="status"
          className="flex items-start gap-2 text-muted-foreground text-sm"
        >
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {mixedSelectionReason()}
        </p>
      ) : null}

      <FinanceDataTable
        columns={columns}
        data={jobs}
        isLoading={isLoading}
        getRowId={(row) => String(row.id)}
        searchPlaceholder={t`Buscar calibração ou cliente…`}
        initialSorting={[{ id: 'approvedAt', desc: true }]}
        enableRowSelection={canSelectRow}
        rowSelection={selection}
        onRowSelectionChange={changeSelection}
        itemNoun={[t`calibração`, t`calibrações`]}
        density="rich"
        mobileLabel={t`Calibrações`}
        emptyIcon={ReceiptTextIcon}
        emptyState={t`Nenhuma calibração avulsa a faturar`}
        emptyDescription={t`Calibrações aprovadas fora de ordem de serviço e ainda sem documento de cobrança aparecem aqui. As de uma OS são faturadas pela OS.`}
        renderMobileRow={(job) => {
          const checked = selection[String(job.id)] === true
          const selectable = canSelectJob(job, anchor)
          const jobId = job.jobId
          const approvedOn = formatFinanceDate(job.approvedAt)
          const term = termLabel(job.paymentTermDays)
          return (
            <li className="flex gap-3 px-3.5 py-3">
              <Checkbox
                className="mt-0.5"
                aria-label={t`Selecionar ${jobId}`}
                checked={checked}
                disabled={!selectable}
                onCheckedChange={(value) => {
                  const next = { ...selection }
                  if (value === true) next[String(job.id)] = true
                  else delete next[String(job.id)]
                  changeSelection(next)
                }}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="truncate font-medium text-sm">
                  {job.customerName}
                </span>
                <span className="text-muted-foreground text-xs">
                  <span className="font-mono">{job.jobId}</span> ·{' '}
                  {job.serviceName} · {job.unitName}
                </span>
                <span className="text-muted-foreground text-xs">
                  {t`aprovada ${approvedOn} · prazo ${term}`}
                </span>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <Money
                    cents={job.priceCents}
                    currency={job.currency}
                    className="font-medium"
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    aria-label={t`Faturar ${jobId}`}
                    onClick={() => openRequest([job])}
                  >
                    {t`Faturar`}
                  </Button>
                </div>
              </div>
            </li>
          )
        }}
        bulkActions={(selected) => {
          const [first] = selected
          const customerName = first?.customerName
          const unitName = first?.unitName
          const selectedCount = formatNumber(selected.length)
          return (
            <>
              {first ? (
                <span className="text-muted-foreground text-xs">
                  {t`Só ${customerName} · ${unitName}: outro cliente entra em outra cobrança.`}
                </span>
              ) : null}
              <Button size="sm" onClick={() => openRequest(selected)}>
                <ReceiptTextIcon />
                {selected.length > 1
                  ? t`Faturar juntas (${selectedCount})`
                  : t`Faturar (1)`}
              </Button>
            </>
          )
        }}
      />

      <ConfirmActionDialog
        open={request !== null}
        onOpenChange={(open) => {
          if (!open) setRequest(null)
        }}
        title={
          consolidated
            ? t`Criar uma cobrança consolidada para ${customerLabel}?`
            : t`Criar a cobrança de ${jobLabel}?`
        }
        description={
          request ? (
            consolidated ? (
              <Trans>
                Um documento de cobrança reúne {requestedCount} calibrações de{' '}
                {requestedCustomer} · {requestedUnit} ({requestedCodes}), no
                total de <MoneyList totals={requestTotals} />, com vencimento
                pelo prazo de pagamento. O documento nasce em rascunho: emitir e
                enviar ao cliente são passos do próprio documento.
              </Trans>
            ) : (
              <Trans>
                Um documento de cobrança para {requestedCustomer} ·{' '}
                {requestedUnit} ({requestedCodes}), no total de{' '}
                <MoneyList totals={requestTotals} />, com vencimento pelo prazo
                de pagamento. O documento nasce em rascunho: emitir e enviar ao
                cliente são passos do próprio documento.
              </Trans>
            )
          ) : null
        }
        confirmLabel={
          consolidated ? t`Criar cobrança consolidada` : t`Criar cobrança`
        }
        pending={createMutation.isPending}
        error={createMutation.error?.message}
        onConfirm={() => {
          if (request) createMutation.mutate(request)
        }}
        finalFocus={() => focusListSearch() ?? true}
      />
    </>
  )
}
